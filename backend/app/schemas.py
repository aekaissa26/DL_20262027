"""Pydantic request / response models.

Field names are snake_case on purpose: Unity's JsonUtility serialises C# fields by
their exact name, so the C# DTOs in BackendConnector.cs use the same names.
"""

from enum import Enum

from pydantic import BaseModel, Field, field_validator


class UserLevel(str, Enum):
    """Controls vocabulary and depth of the answer."""

    high_school = "high_school"
    undergraduate = "undergraduate"
    medical_student = "medical_student"
    clinician = "clinician"


class ExplainAnatomyRequest(BaseModel):
    component_id: str = Field(
        ...,
        min_length=1,
        max_length=64,
        pattern=r"^[A-Za-z0-9_]+$",
        description="Canonical part id = Unity gameObject name, e.g. 'LeftVentricle'.",
        examples=["LeftVentricle"],
    )
    user_query: str = Field(
        ...,
        min_length=1,
        max_length=500,
        examples=["What happens if this artery is blocked?"],
    )
    user_level: UserLevel = UserLevel.medical_student
    session_id: str | None = Field(default=None, max_length=64, description="Optional, for logging/analytics.")

    @field_validator("user_query")
    @classmethod
    def strip_query(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("user_query must not be blank")
        return v


class SourceRef(BaseModel):
    """A knowledge-base chunk the answer was grounded on (shown as a citation in MR)."""

    chunk_id: str
    component_id: str
    section: str
    reference: str
    distance: float


class ExplainAnatomyResponse(BaseModel):
    component_id: str
    display_name: str
    answer: str
    grounded: bool = Field(description="False when the KB had no relevant context and the LLM was NOT called.")
    sources: list[SourceRef] = []
    related_components: list[str] = Field(
        default=[], description="Other part ids the frontend may highlight (e.g. the LAD for a ventricle question)."
    )
    latency_ms: int


class ErrorResponse(BaseModel):
    error: str
    detail: str | None = None


class HealthResponse(BaseModel):
    status: str
    indexed_chunks: int
    components: int
    llm_model: str
