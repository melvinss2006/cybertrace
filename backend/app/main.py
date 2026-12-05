"""CyberTrace FastAPI application entrypoint."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routes import api_router, health
from app.utils.errors import register_exception_handlers


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application instance."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition"],
    )

    register_exception_handlers(application)

    # Root service info, health check, and versioned /api/v1 routes
    @application.get("/", tags=["Health"])
    def read_root() -> dict[str, str]:
        """Return basic API metadata and helpful endpoint paths."""
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "status": "ok",
            "docs": "/docs",
            "health": "/health",
            "api_prefix": settings.api_v1_prefix,
        }

    application.include_router(health.router)
    application.include_router(api_router, prefix=settings.api_v1_prefix)

    return application


app = create_app()
