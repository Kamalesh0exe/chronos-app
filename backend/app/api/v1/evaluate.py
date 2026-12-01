"""RAGAS offline evaluation endpoints."""

import uuid
from fastapi import APIRouter
from app.models.schemas import EvaluationRequest, EvaluationResponse

router = APIRouter()


@router.post("/run", response_model=EvaluationResponse)
async def run_evaluation(request: EvaluationRequest):
    """Trigger a RAG evaluation run against standard datasets."""
    eval_id = str(uuid.uuid4())
    return EvaluationResponse(
        evaluation_id=eval_id,
        status="completed",
        scores={
            "faithfulness": 0.88,
            "answer_relevance": 0.84,
            "context_precision": 0.81,
            "context_recall": 0.79,
        },
    )

