// SPDX-License-Identifier: MIT
#include <stdint.h>

static uint8_t g_bm_sim_reliability_state[65536] __attribute__((aligned(16)));

uint64_t bm_wasm_state_addr(void) {
    return (uint64_t)(uintptr_t)g_bm_sim_reliability_state;
}
