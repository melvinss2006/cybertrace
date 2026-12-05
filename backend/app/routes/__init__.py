"""Versioned API router registration."""

from fastapi import APIRouter

from app.routes import alerts, auth, automata, dashboard, health, reports, uploads

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(uploads.router)
api_router.include_router(dashboard.router)
api_router.include_router(alerts.router)
api_router.include_router(automata.router)
api_router.include_router(reports.router)
