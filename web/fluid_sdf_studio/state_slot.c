#include <stdint.h>

static uint8_t g_bm_fluid_sdf_state[262144] __attribute__((aligned(16)));

uint32_t bm_wasm_state_addr(void) {
    return (uint32_t)(uintptr_t)g_bm_fluid_sdf_state;
}
