"""Centralised settings, loaded from environment variables / .env."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # LLM (OpenAI-compatible)
    llm_base_url: str = "https://api.openai.com/v1"
    llm_api_key: str = ""
    llm_model: str = "gpt-4o-mini"
    llm_temperature: float = 0.0  # 0 = deterministic, lowest hallucination risk
    llm_max_tokens: int = 400  # short answers read better floating in MR
    llm_timeout_s: float = 30.0
    # Reasoning models (e.g. openai/gpt-oss-*) think before answering and that thinking uses the
    # max_tokens budget. "low" leaves the budget for the answer. Leave empty for other models.
    llm_reasoning_effort: str | None = None

    # Embeddings / vector store
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    chroma_dir: str = "./chroma_db"
    collection_name: str = "heart_anatomy"
    knowledge_base_path: str = "./data/knowledge_base.json"

    # Retrieval guardrails
    retrieval_k: int = 5
    max_distance: float = 0.75

    cors_origins: str = "*"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
