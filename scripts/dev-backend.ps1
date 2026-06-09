# Start LangGraph backend using conda env: gflq
Set-Location "$PSScriptRoot\..\backend"

# Avoid GBK decode errors on Windows when langgraph-api loads OpenAPI specs
$env:PYTHONUTF8 = "1"
$env:PYTHONIOENCODING = "utf-8"

conda activate gflq
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to activate conda env 'gflq'. Run: conda env list"
    exit 1
}
langgraph dev
