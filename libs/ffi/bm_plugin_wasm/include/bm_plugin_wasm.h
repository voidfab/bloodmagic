/* MIT License - bm_plugin_wasm C11 Host ABI Header */
#ifndef BM_PLUGIN_WASM_H
#define BM_PLUGIN_WASM_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define BM_PLUGIN_WASM_ABI_VERSION 1u
#define BM_WASM_MAGIC              0x6D736100u /* "\0asm" little-endian */
#define BM_WASM_VERSION_1          1u

#define BM_WASM_CAP_NONE           0u
#define BM_WASM_CAP_WIDGETS        (1u << 0)
#define BM_WASM_CAP_THEMES         (1u << 1)
#define BM_WASM_CAP_COMMANDS       (1u << 2)
#define BM_WASM_CAP_SHADER_PASSES  (1u << 3)
#define BM_WASM_CAP_DATA_PROVIDERS (1u << 4)
#define BM_WASM_CAP_KNOWN_MASK     0x1Fu

#define BM_WASM_OK                    0
#define BM_WASM_ERR_FUEL_EXPIRED     -1
#define BM_WASM_ERR_IMPORT_DENIED    -2
#define BM_WASM_ERR_TRAP_OOB         -3
#define BM_WASM_ERR_TRAP_DIV_ZERO    -4
#define BM_WASM_ERR_CAP_DENIED       -5
#define BM_WASM_ERR_ABI_MISMATCH     -6
#define BM_WASM_ERR_CRASH_QUARANTINED -7
#define BM_WASM_ERR_BAD_MAGIC        -8
#define BM_WASM_ERR_BAD_MODULE       -9
#define BM_WASM_ERR_DIGEST_MISMATCH  -10
#define BM_WASM_ERR_REENTRANT        -11
#define BM_WASM_ERR_INVALID_SLOT     -12

typedef enum WasmTrapKind {
    WasmTrapKind_None             = 0u,
    WasmTrapKind_FuelExpired      = 1u,
    WasmTrapKind_ImportDenied     = 2u,
    WasmTrapKind_TrapOob          = 3u,
    WasmTrapKind_TrapDivZero      = 4u,
    WasmTrapKind_CapDenied        = 5u,
    WasmTrapKind_AbiMismatch      = 6u,
    WasmTrapKind_CrashQuarantined = 7u,
    WasmTrapKind_BadMagic         = 8u,
    WasmTrapKind_BadModule        = 9u,
    WasmTrapKind_DigestMismatch   = 10u,
    WasmTrapKind_Reentrant        = 11u,
    WasmTrapKind_InvalidSlot      = 12u
} WasmTrapKind;

typedef struct WasmHostConfig {
    uint32_t abi_version;
    uint32_t max_memory_bytes;
    uint64_t default_fuel;
    uint32_t host_cap_ceiling;
    uint32_t quarantine_threshold;
    uint32_t allow_imports;
    uint32_t max_import_count;
    uint32_t flags;
    uint32_t reserved;
} WasmHostConfig;

typedef struct WasmPluginHeader {
    uint32_t plugin_id;
    uint32_t abi_version;
    uint16_t version_major;
    uint16_t version_minor;
    uint16_t version_patch;
    uint16_t reserved0;
    uint32_t manifest_caps;
    uint32_t granted_caps;
    uint32_t binary_len;
    uint32_t import_count;
    uint64_t binary_digest;
    uint64_t manifest_digest;
} WasmPluginHeader;

typedef struct WasmFuelStats {
    uint64_t budget;
    uint64_t consumed;
    uint64_t remaining;
    uint64_t peak_call_fuel;
    uint64_t call_count;
    uint32_t trap_count;
    uint32_t quarantined;
} WasmFuelStats;

typedef struct WasmCallResult {
    int32_t status;
    uint32_t trap_kind;
    uint64_t fuel_used;
    uint64_t fuel_remaining;
    uint64_t generation;
    uint64_t return_value;
    uint32_t active_frames;
    uint32_t reserved;
} WasmCallResult;

typedef struct WasmCapGrant {
    uint32_t plugin_id;
    uint32_t host_grant_mask;
    uint32_t manifest_caps;
    uint32_t effective_caps;
    uint64_t generation;
    uint32_t flags;
    uint32_t reserved;
} WasmCapGrant;

typedef struct BmPluginWasmHostVTable {
    uint32_t abi_version;
    uint32_t reserved;
    void *user_data;
    int32_t (*load_module)(
        void *user_data,
        const WasmPluginHeader *header,
        const uint8_t *wasm_bytes,
        size_t wasm_len,
        uint64_t *out_generation
    );
    int32_t (*invoke)(
        void *user_data,
        uint32_t plugin_id,
        uint32_t export_id,
        uint64_t fuel_budget,
        uint64_t arg0,
        WasmCallResult *out_result
    );
    int32_t (*query_fuel)(void *user_data, uint32_t plugin_id, WasmFuelStats *out_stats);
    int32_t (*unload)(void *user_data, uint32_t plugin_id);
} BmPluginWasmHostVTable;

#if defined(__STDC_VERSION__) && __STDC_VERSION__ >= 201112L
_Static_assert(sizeof(WasmHostConfig) == 40, "WasmHostConfig: size");
_Static_assert(_Alignof(WasmHostConfig) == 8, "WasmHostConfig: align");
_Static_assert(offsetof(WasmHostConfig, default_fuel) == 8, "WasmHostConfig.default_fuel: offset");
_Static_assert(offsetof(WasmHostConfig, host_cap_ceiling) == 16, "WasmHostConfig.host_cap_ceiling: offset");
_Static_assert(offsetof(WasmHostConfig, allow_imports) == 24, "WasmHostConfig.allow_imports: offset");

_Static_assert(sizeof(WasmPluginHeader) == 48, "WasmPluginHeader: size");
_Static_assert(_Alignof(WasmPluginHeader) == 8, "WasmPluginHeader: align");
_Static_assert(offsetof(WasmPluginHeader, manifest_caps) == 16, "WasmPluginHeader.manifest_caps: offset");
_Static_assert(offsetof(WasmPluginHeader, binary_digest) == 32, "WasmPluginHeader.binary_digest: offset");
_Static_assert(offsetof(WasmPluginHeader, manifest_digest) == 40, "WasmPluginHeader.manifest_digest: offset");

_Static_assert(sizeof(WasmFuelStats) == 48, "WasmFuelStats: size");
_Static_assert(_Alignof(WasmFuelStats) == 8, "WasmFuelStats: align");
_Static_assert(offsetof(WasmFuelStats, call_count) == 32, "WasmFuelStats.call_count: offset");
_Static_assert(offsetof(WasmFuelStats, trap_count) == 40, "WasmFuelStats.trap_count: offset");
_Static_assert(offsetof(WasmFuelStats, quarantined) == 44, "WasmFuelStats.quarantined: offset");

_Static_assert(sizeof(WasmCallResult) == 48, "WasmCallResult: size");
_Static_assert(_Alignof(WasmCallResult) == 8, "WasmCallResult: align");
_Static_assert(offsetof(WasmCallResult, fuel_used) == 8, "WasmCallResult.fuel_used: offset");
_Static_assert(offsetof(WasmCallResult, generation) == 24, "WasmCallResult.generation: offset");
_Static_assert(offsetof(WasmCallResult, active_frames) == 40, "WasmCallResult.active_frames: offset");

_Static_assert(sizeof(WasmCapGrant) == 32, "WasmCapGrant: size");
_Static_assert(_Alignof(WasmCapGrant) == 8, "WasmCapGrant: align");
_Static_assert(offsetof(WasmCapGrant, effective_caps) == 12, "WasmCapGrant.effective_caps: offset");
_Static_assert(offsetof(WasmCapGrant, generation) == 16, "WasmCapGrant.generation: offset");
#endif

#ifdef __cplusplus
}
#endif

#endif
