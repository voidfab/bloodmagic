#include <stdint.h>

// MVT wire input (8 MiB max) is copied before writing the compact draw
// stream over it. This window is reused for every tile in the worker.
static uint32_t words[4 * 1024 * 1024] __attribute__((aligned(16)));

uint32_t vector_addr(void) {
    return (uint32_t)(uintptr_t)words;
}
