from fastapi import APIRouter, HTTPException

router = APIRouter()


@router.post("/clusters")
async def create_clusters_placeholder() -> dict[str, str]:
    raise HTTPException(
        status_code=501,
        detail="Cluster writing is intentionally outside the MVP scope.",
    )
