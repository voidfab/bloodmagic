#include <stdint.h>

// Six floats per star plus a separate range for hub positions and outputs.
static float catalog[120000 * 6 + 4096] __attribute__((aligned(16)));

uint32_t atlas_catalog_addr(void) {
    return (uint32_t)(uintptr_t)catalog;
}
