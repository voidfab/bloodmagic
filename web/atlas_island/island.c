#include <stdint.h>

// Height, two packed RGBA band groups. Native workspace workers hold no
// references to this array after copying out the three planes.
static float grid[1024 * 768 * 3] __attribute__((aligned(16)));

uint32_t atlas_terrain_addr(void) {
    return (uint32_t)(uintptr_t)grid;
}
