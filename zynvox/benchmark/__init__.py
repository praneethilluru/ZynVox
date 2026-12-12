"""ZynVox benchmark suite.

Comprehensive benchmarking of ASR backends using public datasets,
run through the same pipeline as real-time streaming.

Usage:
    zynvox bench                           # benchmark current backend
    zynvox bench --backend whisper --json results.json
    zynvox bench --languages en,fr,es      # multilingual
    zynvox bench --quick                   # fast subset

Programmatic:
    from zynvox.benchmark import BenchmarkRunner
    import asyncio

    runner = BenchmarkRunner(backend="whisper", model_size="base")
    report = asyncio.run(runner.run())
    print(report.summary_table())
"""

from zynvox.benchmark.datasets import (
    BENCHMARK_CATALOG,
    get_benchmark_samples,
)
from zynvox.benchmark.metrics import BenchmarkReport, SampleResult
from zynvox.benchmark.runner import BenchmarkRunner

__all__ = [
    "BENCHMARK_CATALOG",
    "BenchmarkReport",
    "BenchmarkRunner",
    "SampleResult",
    "get_benchmark_samples",
]
