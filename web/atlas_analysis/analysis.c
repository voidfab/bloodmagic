#include <stdint.h>

// Three bands of at most 65,536 doubles. The same working set is
// reused for batches of 32,768 input triangles and aggregate results.
static double samples[3 * 65536] __attribute__((aligned(16)));

uint32_t analysis_addr(void) {
    return (uint32_t)(uintptr_t)samples;
}
