FROM python:3.11-slim AS builder

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

FROM python:3.11-slim

WORKDIR /app

RUN useradd --create-home --uid 10001 appuser

COPY --from=builder /install /usr/local
COPY pinyin_tool.py .
COPY pinyin_types.py .
COPY public ./public

ENV PYTHONUNBUFFERED=1

USER appuser

EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request; from pinyin_tool import convert_pinyin_text; assert convert_pinyin_text('中文', 'TONE2') == 'zho1ng we2n'; urllib.request.urlopen('http://127.0.0.1:7860/', timeout=3).read(64)" || exit 1

CMD ["python", "-m", "http.server", "7860", "--directory", "public", "--bind", "0.0.0.0"]
