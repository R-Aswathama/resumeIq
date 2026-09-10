FROM python:3.12-slim

# 0.16.9 currently segfaults while loading FontAwesome's OTF in this template.
# Keep the last verified release pinned until that compatibility issue is resolved.
ARG TECTONIC_VERSION=0.15.0
ARG TARGETARCH
ARG VALIDATE_STYLE_MATRIX=false
ARG TECTONIC_AMD64_SHA256=dfb82876f2986862996e564fa507a9e576e0c1e3bee63c2c1bd677c2543e6407
ARG TECTONIC_ARM64_SHA256=1f59f9fb8eb65e8ba18658fc9016767e7d3e12488ded8b8fffa34254e51ce42c

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    TECTONIC_UNTRUSTED_MODE=1 \
    SOURCE_DATE_EPOCH=0 \
    HOME=/home/renderer

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl fontconfig \
    && rm -rf /var/lib/apt/lists/* \
        && case "${TARGETARCH}" in \
                 amd64) TECTONIC_ARCH="x86_64"; TECTONIC_SHA256="${TECTONIC_AMD64_SHA256}" ;; \
                 arm64) TECTONIC_ARCH="aarch64"; TECTONIC_SHA256="${TECTONIC_ARM64_SHA256}" ;; \
                 *) echo "Unsupported renderer architecture: ${TARGETARCH}" >&2; exit 1 ;; \
             esac \
    && curl --fail --location --silent --show-error \
            "https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%40${TECTONIC_VERSION}/tectonic-${TECTONIC_VERSION}-${TECTONIC_ARCH}-unknown-linux-musl.tar.gz" \
      --output /tmp/tectonic.tar.gz \
    && echo "${TECTONIC_SHA256}  /tmp/tectonic.tar.gz" | sha256sum --check --strict \
    && tar -xzf /tmp/tectonic.tar.gz -C /usr/local/bin tectonic \
    && rm /tmp/tectonic.tar.gz \
    && useradd --create-home --uid 10001 --shell /usr/sbin/nologin renderer

WORKDIR /srv/renderer
COPY renderer/requirements.txt ./requirements.txt
RUN python -m pip install --no-cache-dir --upgrade pip==26.2.1 \
    && python -m pip install --no-cache-dir -r requirements.txt

COPY renderer/app ./app
COPY renderer/templates ./templates
COPY renderer/fixtures ./fixtures
COPY renderer/scripts ./scripts
RUN chown -R renderer:renderer /srv/renderer /home/renderer

USER renderer

# Download every package used by the fixed template during the image build,
# then prove that the same fixture compiles with network access disabled.
RUN mkdir -p /tmp/tectonic-warm \
    && tectonic --untrusted --outdir /tmp/tectonic-warm fixtures/smoke.tex \
    && rm -rf /tmp/tectonic-warm \
    && mkdir -p /tmp/tectonic-offline \
    && tectonic --untrusted --only-cached --outdir /tmp/tectonic-offline fixtures/smoke.tex \
    && rm -rf /tmp/tectonic-offline \
    && mkdir -p /tmp/tectonic-v2 \
    && python scripts/generate_standard_v2_fixture.py \
    && tectonic --untrusted --only-cached --outdir /tmp/tectonic-v2 /tmp/tectonic-v2/resume.tex \
    && test -s /tmp/tectonic-v2/resume.pdf \
    && rm -rf /tmp/tectonic-v2 \
    && python scripts/generate_flexible_fixture.py \
        && for template in professional compact student; do \
            tectonic --untrusted --outdir "/tmp/tectonic-flexible/$template" "/tmp/tectonic-flexible/$template/resume.tex" || exit 1; \
          done \
        && find /tmp/tectonic-flexible -type f ! -name resume.tex -delete \
        && for template in professional compact student; do \
            tectonic --untrusted --only-cached --outdir "/tmp/tectonic-flexible/$template" "/tmp/tectonic-flexible/$template/resume.tex" || exit 1; \
            test -s "/tmp/tectonic-flexible/$template/resume.pdf" || exit 1; \
             done \
    && rm -rf /tmp/tectonic-flexible \
    && python scripts/generate_style_matrix.py \
    && python scripts/compile_style_matrix.py warm \
        && if [ "$VALIDATE_STYLE_MATRIX" = "true" ]; then \
                 python scripts/compile_style_matrix.py offline; \
             else \
                 python scripts/compile_style_matrix.py smoke; \
             fi \
    && rm -rf /tmp/tectonic-style-matrix \
    && python scripts/validate_style_inheritance.py

EXPOSE 8080
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
