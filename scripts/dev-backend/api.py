"""
DEVELOPMENT ONLY. Serves the real `clinical.app` with the signed report PDFs that seed.py made.

Production keeps final reports in an immutable S3 store. This stack has none, so the store is the backend's own in-memory
one, filled from the file the seed wrote. Nothing else differs from a normal start.
"""

import os
import pickle  # noqa: S403 -- reads only the file this stack's own seed wrote

import uvicorn

import clinical.artifact_store as artifact_store

if os.environ.get("GEPER_DEV_SEED") != "disposable":
    raise SystemExit("api.py runs only inside the disposable dev stack (see stack.sh).")

store = artifact_store.InMemoryObjectStore(store_id="memory:dev")
with open("/state/artifacts.pkl", "rb") as fh:
    store._objects.update(pickle.load(fh))  # noqa: S301
settings = artifact_store.ArtifactSettings(store=store, staging_retention_days=1)
artifact_store.cached_settings_from_environment = lambda: settings

from clinical.app import app  # noqa: E402

uvicorn.run(app, host="0.0.0.0", port=8000)  # noqa: S104 -- published on 127.0.0.1 only
