#include <stdint.h>

// 4096 spans. Seven source values, then a count and up to four XYZ pairs.
// The camera reuses the same window for batches of 32k vertices.
static double batch[4096 * 32] __attribute__((aligned(16)));

uint32_t plans_addr(void) {
    return (uint32_t)(uintptr_t)batch;
}
