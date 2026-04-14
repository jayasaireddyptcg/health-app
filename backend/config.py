"""Prāna Health — Config"""
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    APP_NAME: str = "Prāna Health"
    DEBUG: bool = False

    DATABASE_URL: str = "postgresql+asyncpg://prana:prana_secret@localhost:5432/prana_health"
    SECRET_KEY: str = "change-me-in-production"
    JWT_ALGO: str = "HS256"
    TOKEN_EXPIRE_HOURS: int = 24

    GCP_PROJECT_ID: str = ""
    GCP_LOCATION: str = "asia-south1"
    GEMINI_MODEL: str = "gemini-2.0-flash"
    GEMINI_FALLBACK_REGIONS: str = "us-central1,europe-west4"

    UPLOAD_DIR: str = "./uploads"
    MAX_UPLOAD_MB: int = 25
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_WEBHOOK_SECRET: str = ""
    # Razorpay recurring plan IDs (set these in env to match your Razorpay plans)
    RAZORPAY_PLAN_ANNUAL_ID: str = ""
    RAZORPAY_PLAN_BIANNUAL_ID: str = ""

    # When true, newly registered labs are immediately marked as verified (local/dev only).
    LAB_AUTO_VERIFY: bool = False

    @property
    def cors_list(self): return [o.strip() for o in self.CORS_ORIGINS.split(",")]
    @property
    def fallback_regions(self): return [self.GCP_LOCATION] + [r.strip() for r in self.GEMINI_FALLBACK_REGIONS.split(",")]

    class Config:
        env_file = ".env"


@lru_cache()
def get_settings(): return Settings()
