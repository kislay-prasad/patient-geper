# Development and testing only. Not a deployment image.
# Build context is the backend's clinical/ directory; its source is mounted at run time, not copied.
FROM python:3.12-slim
COPY requirements-dev.lock /tmp/requirements-dev.lock
RUN pip install --no-cache-dir -r /tmp/requirements-dev.lock
WORKDIR /src
