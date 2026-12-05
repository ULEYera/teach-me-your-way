import inspect
import google.genai as genai
from google.genai import types

print("google-genai version:", getattr(genai, "__version__", "unknown"))
print("\n=== genai.Client.__init__ ===")
print(inspect.signature(genai.Client.__init__))

print("\n=== types.GenerateContentConfig fields ===")
print(list(types.GenerateContentConfig.model_fields.keys()))

print("\n=== types.ThinkingConfig fields ===")
if hasattr(types, "ThinkingConfig"):
    print(list(types.ThinkingConfig.model_fields.keys()))
if hasattr(types, "ThinkingLevel"):
    print("ThinkingLevel:", [x for x in dir(types.ThinkingLevel) if not x.startswith("_")])

print("\n=== types.ImageConfig fields ===")
if hasattr(types, "ImageConfig"):
    print(list(types.ImageConfig.model_fields.keys()))

print("\n=== types.GenerateVideosConfig fields ===")
if hasattr(types, "GenerateVideosConfig"):
    print(list(types.GenerateVideosConfig.model_fields.keys()))

print("\n=== Models.generate_videos signature ===")
print(inspect.signature(genai.models.Models.generate_videos))

print("\n=== Operations methods ===")
print([m for m in dir(genai.operations.Operations) if not m.startswith("_")])
