from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    google_cloud_project: str = ""
    app_region: str = "asia-southeast1"

    audio_model: str = "gemini-3.5-transcribe"
    vision_model: str = "gemini-4-hydrogen"
    lesson_model: str = "gemini-4-hydrogen"
    image_model: str = "gemini-nano-banana-2.1"
    video_model: str = "gemini-omni-1.2-flash"
    fallback_multimodal_model: str = "gemini-3.5-flash"

    text_model_location: str = "global"
    image_model_location: str = "global"
    video_model_location: str = "global"

    google_genai_use_enterprise: bool = True

    gcs_bucket_name: str = ""
    firestore_database: str = "(default)"
    local_data_dir: str = str(Path(__file__).resolve().parents[2] / "local_data")

    demo_access_code: str = ""
    session_secret: str = "dev-only-ephemeral-secret-change-in-prod"
    cookie_secure: bool = False

    max_global_generation_requests: int = 100
    max_video_generations_per_lesson: int = 1
    max_image_generations_per_lesson: int = 2
    max_analysis_retries_per_lesson: int = 3

    # Upload limits enforced on server and UI
    max_audio_bytes: int = 15 * 1024 * 1024  # 15 MB
    max_audio_duration_sec: float = 180.0  # 3 minutes
    max_image_bytes: int = 8 * 1024 * 1024  # 8 MB per photo
    max_images_per_lesson: int = 6
    max_video_bytes: int = 50 * 1024 * 1024  # 50 MB clip (up to 2 minutes)
    max_video_duration_sec: float = 120.0  # 2 minutes


@lru_cache
def get_settings() -> Settings:
    return Settings()
