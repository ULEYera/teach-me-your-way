import json
import os
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from .config import Settings
from .schemas import LessonRecord, VideoJobRecord


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class StorageBackend:
    """Abstraction over Firestore + GCS (cloud) or local disk (tests/local dev)."""

    def save_lesson(self, lesson: LessonRecord) -> None:
        raise NotImplementedError

    def get_lesson(self, lesson_id: str) -> Optional[LessonRecord]:
        raise NotImplementedError

    def list_lessons_for_owner(self, owner_session_id: str) -> list[LessonRecord]:
        raise NotImplementedError

    def find_lesson_by_share_token(self, token: str) -> Optional[LessonRecord]:
        raise NotImplementedError

    def delete_lesson_record(self, lesson_id: str) -> None:
        raise NotImplementedError

    def save_video_job(self, job: VideoJobRecord) -> None:
        raise NotImplementedError

    def get_video_job(self, job_id: str) -> Optional[VideoJobRecord]:
        raise NotImplementedError

    def find_video_job_by_idempotency(
        self, lesson_id: str, idempotency_key: str
    ) -> Optional[VideoJobRecord]:
        raise NotImplementedError

    def claim_video_job(
        self, job: VideoJobRecord, max_global_requests: int
    ) -> tuple[VideoJobRecord, bool]:
        """Atomically claim a video job slot by idempotency_key and global cap.

        Returns (job, created_new). If a job already exists for (lesson_id, idempotency_key),
        returns (existing_job, False) without incrementing the global counter.
        """
        raise NotImplementedError

    def increment_global_generation_counter(self, max_global_requests: int) -> int:
        """Transactionally increment and return global generation count, or raise RuntimeError."""
        raise NotImplementedError

    def get_global_generation_count(self) -> int:
        raise NotImplementedError

    def put_media_bytes(self, storage_key: str, data: bytes, content_type: str) -> Optional[str]:
        """Store media bytes privately. Returns gs:// URI if stored in GCS, else None."""
        raise NotImplementedError

    def get_media_bytes(self, storage_key: str) -> Optional[bytes]:
        raise NotImplementedError

    def delete_media_object(self, storage_key: str) -> None:
        raise NotImplementedError

    def get_gcs_uri_for_key(self, storage_key: str) -> Optional[str]:
        return None


class LocalStorageBackend(StorageBackend):
    """Thread-safe local filesystem storage for unit tests and local development."""

    def __init__(self, root_dir: str) -> None:
        self.root = Path(root_dir)
        self.lessons_dir = self.root / "lessons"
        self.jobs_dir = self.root / "video_jobs"
        self.media_dir = self.root / "media"
        self.counters_file = self.root / "counters.json"
        for d in (self.lessons_dir, self.jobs_dir, self.media_dir):
            d.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()

    def _safe_media_path(self, storage_key: str) -> Path:
        clean = storage_key.lstrip("/").replace("..", "")
        path = (self.media_dir / clean).resolve()
        if not str(path).startswith(str(self.media_dir.resolve())):
            raise ValueError("Invalid storage key path")
        return path

    def save_lesson(self, lesson: LessonRecord) -> None:
        with self._lock:
            p = self.lessons_dir / f"{lesson.id}.json"
            p.write_text(lesson.model_dump_json(indent=2), encoding="utf-8")

    def get_lesson(self, lesson_id: str) -> Optional[LessonRecord]:
        p = self.lessons_dir / f"{lesson_id}.json"
        if not p.exists():
            return None
        return LessonRecord.model_validate_json(p.read_text(encoding="utf-8"))

    def list_lessons_for_owner(self, owner_session_id: str) -> list[LessonRecord]:
        results: list[LessonRecord] = []
        for p in self.lessons_dir.glob("*.json"):
            try:
                lesson = LessonRecord.model_validate_json(p.read_text(encoding="utf-8"))
                if lesson.owner_session_id == owner_session_id and lesson.status != "deleted":
                    results.append(lesson)
            except Exception:
                continue
        results.sort(key=lambda x: x.updated_at, reverse=True)
        return results

    def find_lesson_by_share_token(self, token: str) -> Optional[LessonRecord]:
        for p in self.lessons_dir.glob("*.json"):
            try:
                lesson = LessonRecord.model_validate_json(p.read_text(encoding="utf-8"))
                if (
                    lesson.status == "approved"
                    and lesson.share.enabled
                    and lesson.share.publish_consent
                    and lesson.share.token == token
                ):
                    return lesson
            except Exception:
                continue
        return None

    def delete_lesson_record(self, lesson_id: str) -> None:
        with self._lock:
            p = self.lessons_dir / f"{lesson_id}.json"
            if p.exists():
                p.unlink()

    def save_video_job(self, job: VideoJobRecord) -> None:
        with self._lock:
            p = self.jobs_dir / f"{job.job_id}.json"
            p.write_text(job.model_dump_json(indent=2), encoding="utf-8")

    def get_video_job(self, job_id: str) -> Optional[VideoJobRecord]:
        p = self.jobs_dir / f"{job_id}.json"
        if not p.exists():
            return None
        return VideoJobRecord.model_validate_json(p.read_text(encoding="utf-8"))

    def find_video_job_by_idempotency(
        self, lesson_id: str, idempotency_key: str
    ) -> Optional[VideoJobRecord]:
        for p in self.jobs_dir.glob("*.json"):
            try:
                job = VideoJobRecord.model_validate_json(p.read_text(encoding="utf-8"))
                if job.lesson_id == lesson_id and job.idempotency_key == idempotency_key:
                    return job
            except Exception:
                continue
        return None

    def _read_count_unlocked(self) -> int:
        if not self.counters_file.exists():
            return 0
        data = json.loads(self.counters_file.read_text(encoding="utf-8"))
        return int(data.get("global_generation_requests", 0))

    def _write_count_unlocked(self, count: int) -> None:
        self.counters_file.write_text(
            json.dumps({"global_generation_requests": count}), encoding="utf-8"
        )

    def claim_video_job(
        self, job: VideoJobRecord, max_global_requests: int
    ) -> tuple[VideoJobRecord, bool]:
        with self._lock:
            existing = self.find_video_job_by_idempotency(job.lesson_id, job.idempotency_key)
            if existing is not None:
                return existing, False
            current = self._read_count_unlocked()
            if current >= max_global_requests:
                raise RuntimeError(
                    f"Project-wide generation request cap ({max_global_requests}) reached."
                )
            self._write_count_unlocked(current + 1)
            p = self.jobs_dir / f"{job.job_id}.json"
            p.write_text(job.model_dump_json(indent=2), encoding="utf-8")
            return job, True

    def increment_global_generation_counter(self, max_global_requests: int) -> int:
        with self._lock:
            current = self._read_count_unlocked()
            if current >= max_global_requests:
                raise RuntimeError(
                    f"Project-wide generation request cap ({max_global_requests}) reached."
                )
            new_val = current + 1
            self._write_count_unlocked(new_val)
            return new_val

    def get_global_generation_count(self) -> int:
        with self._lock:
            return self._read_count_unlocked()

    def put_media_bytes(self, storage_key: str, data: bytes, content_type: str) -> Optional[str]:
        path = self._safe_media_path(storage_key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return None

    def get_media_bytes(self, storage_key: str) -> Optional[bytes]:
        path = self._safe_media_path(storage_key)
        if not path.exists():
            return None
        return path.read_bytes()

    def delete_media_object(self, storage_key: str) -> None:
        path = self._safe_media_path(storage_key)
        if path.exists():
            path.unlink()


class GCPStorageBackend(StorageBackend):
    """Firestore + private Google Cloud Storage backend for Cloud Run deployment."""

    def __init__(self, project_id: str, bucket_name: str, database: str = "(default)") -> None:
        from google.cloud import firestore, storage

        self.project_id = project_id
        self.bucket_name = bucket_name
        self.db = firestore.Client(project=project_id, database=database)
        self.gcs = storage.Client(project=project_id)
        self.bucket = self.gcs.bucket(bucket_name)

    def save_lesson(self, lesson: LessonRecord) -> None:
        self.db.collection("lessons").document(lesson.id).set(lesson.model_dump())

    def get_lesson(self, lesson_id: str) -> Optional[LessonRecord]:
        snap = self.db.collection("lessons").document(lesson_id).get()
        if not snap.exists:
            return None
        return LessonRecord.model_validate(snap.to_dict())

    def list_lessons_for_owner(self, owner_session_id: str) -> list[LessonRecord]:
        query = (
            self.db.collection("lessons")
            .where("owner_session_id", "==", owner_session_id)
            .stream()
        )
        results = []
        for doc in query:
            lesson = LessonRecord.model_validate(doc.to_dict())
            if lesson.status != "deleted":
                results.append(lesson)
        results.sort(key=lambda x: x.updated_at, reverse=True)
        return results

    def find_lesson_by_share_token(self, token: str) -> Optional[LessonRecord]:
        query = (
            self.db.collection("lessons")
            .where("share.token", "==", token)
            .limit(1)
            .stream()
        )
        for doc in query:
            lesson = LessonRecord.model_validate(doc.to_dict())
            if (
                lesson.status == "approved"
                and lesson.share.enabled
                and lesson.share.publish_consent
            ):
                return lesson
        return None

    def delete_lesson_record(self, lesson_id: str) -> None:
        self.db.collection("lessons").document(lesson_id).delete()

    def save_video_job(self, job: VideoJobRecord) -> None:
        self.db.collection("video_jobs").document(job.job_id).set(job.model_dump())

    def get_video_job(self, job_id: str) -> Optional[VideoJobRecord]:
        snap = self.db.collection("video_jobs").document(job_id).get()
        if not snap.exists:
            return None
        return VideoJobRecord.model_validate(snap.to_dict())

    def find_video_job_by_idempotency(
        self, lesson_id: str, idempotency_key: str
    ) -> Optional[VideoJobRecord]:
        claim_id = f"{lesson_id}__{idempotency_key}"
        claim_snap = self.db.collection("video_job_claims").document(claim_id).get()
        if claim_snap.exists:
            job_id = claim_snap.to_dict().get("job_id")
            if job_id:
                return self.get_video_job(job_id)
        return None

    def claim_video_job(
        self, job: VideoJobRecord, max_global_requests: int
    ) -> tuple[VideoJobRecord, bool]:
        from google.cloud import firestore

        claim_id = f"{job.lesson_id}__{job.idempotency_key}"
        claim_ref = self.db.collection("video_job_claims").document(claim_id)
        job_ref = self.db.collection("video_jobs").document(job.job_id)
        counter_ref = self.db.collection("counters").document("global")

        @firestore.transactional
        def _txn(transaction):
            claim_snap = claim_ref.get(transaction=transaction)
            if claim_snap.exists:
                existing_id = claim_snap.to_dict().get("job_id")
                existing_snap = self.db.collection("video_jobs").document(existing_id).get(
                    transaction=transaction
                )
                if existing_snap.exists:
                    return VideoJobRecord.model_validate(existing_snap.to_dict()), False

            counter_snap = counter_ref.get(transaction=transaction)
            current = (
                int(counter_snap.to_dict().get("global_generation_requests", 0))
                if counter_snap.exists
                else 0
            )
            if current >= max_global_requests:
                raise RuntimeError(
                    f"Project-wide generation request cap ({max_global_requests}) reached."
                )

            transaction.set(
                counter_ref, {"global_generation_requests": current + 1}, merge=True
            )
            transaction.set(claim_ref, {"job_id": job.job_id, "created_at": job.created_at})
            transaction.set(job_ref, job.model_dump())
            return job, True

        transaction = self.db.transaction()
        return _txn(transaction)

    def increment_global_generation_counter(self, max_global_requests: int) -> int:
        from google.cloud import firestore

        counter_ref = self.db.collection("counters").document("global")

        @firestore.transactional
        def _txn(transaction):
            snap = counter_ref.get(transaction=transaction)
            current = (
                int(snap.to_dict().get("global_generation_requests", 0))
                if snap.exists
                else 0
            )
            if current >= max_global_requests:
                raise RuntimeError(
                    f"Project-wide generation request cap ({max_global_requests}) reached."
                )
            new_val = current + 1
            transaction.set(counter_ref, {"global_generation_requests": new_val}, merge=True)
            return new_val

        transaction = self.db.transaction()
        return _txn(transaction)

    def get_global_generation_count(self) -> int:
        snap = self.db.collection("counters").document("global").get()
        if not snap.exists:
            return 0
        return int(snap.to_dict().get("global_generation_requests", 0))

    def put_media_bytes(self, storage_key: str, data: bytes, content_type: str) -> Optional[str]:
        blob = self.bucket.blob(storage_key)
        blob.upload_from_string(data, content_type=content_type)
        return f"gs://{self.bucket_name}/{storage_key}"

    def get_media_bytes(self, storage_key: str) -> Optional[bytes]:
        blob = self.bucket.blob(storage_key)
        if not blob.exists():
            return None
        return blob.download_as_bytes()

    def delete_media_object(self, storage_key: str) -> None:
        blob = self.bucket.blob(storage_key)
        if blob.exists():
            blob.delete()

    def get_gcs_uri_for_key(self, storage_key: str) -> Optional[str]:
        return f"gs://{self.bucket_name}/{storage_key}"


_storage_singleton: Optional[StorageBackend] = None


def get_storage(settings: Settings) -> StorageBackend:
    global _storage_singleton
    if _storage_singleton is not None:
        return _storage_singleton
    if settings.google_cloud_project and settings.gcs_bucket_name and not os.getenv("USE_LOCAL_STORAGE"):
        _storage_singleton = GCPStorageBackend(
            project_id=settings.google_cloud_project,
            bucket_name=settings.gcs_bucket_name,
            database=settings.firestore_database,
        )
    else:
        _storage_singleton = LocalStorageBackend(settings.local_data_dir)
    return _storage_singleton
