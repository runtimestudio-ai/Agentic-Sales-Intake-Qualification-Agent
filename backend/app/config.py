from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    groq_api_key: str
    groq_model: str = "llama-3.3-70b-versatile"

    intent_score_comparing_threshold: int = 30
    intent_score_decision_threshold: int = 70
    min_comparing_signals: int = 2
    min_turns_for_scheduling: int = 3

    calendly_link: str = "https://calendly.com/your-team/sales-demo"

    allowed_origins: str = "http://localhost:3000"
    environment: str = "development"

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

    @property
    def allowed_origins_list(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",")]


@lru_cache()
def get_settings() -> Settings:
    return Settings()
