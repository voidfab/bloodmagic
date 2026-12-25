#include <stdint.h>

static uint8_t g_bm_algebra_compute_state[131072] __attribute__((aligned(16)));

uint32_t bm_wasm_state_addr(void) {
    return (uint32_t)(uintptr_t)g_bm_algebra_compute_state;
}
