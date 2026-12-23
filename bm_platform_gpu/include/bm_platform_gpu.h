/*
 * MIT License
 *
 * Copyright (c) 2026 BloodMagic Contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

#ifndef BM_PLATFORM_GPU_H
#define BM_PLATFORM_GPU_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define BM_PLATFORM_GPU_ABI_VERSION 1u
#define BM_SPIRV_MAGIC 0x07230203u

typedef enum BmGpuBackendKind {
    BM_GPU_BACKEND_METAL = 0,
    BM_GPU_BACKEND_VULKAN = 1,
    BM_GPU_BACKEND_DX12 = 2,
    BM_GPU_BACKEND_WEBGPU = 3
} BmGpuBackendKind;

typedef enum BmGpuBufferUsage {
    BM_GPU_BUFFER_UNIFORM = 1u << 0,
    BM_GPU_BUFFER_STORAGE = 1u << 1,
    BM_GPU_BUFFER_TRANSFER_SRC = 1u << 2,
    BM_GPU_BUFFER_TRANSFER_DST = 1u << 3,
    BM_GPU_BUFFER_VERTEX = 1u << 4,
    BM_GPU_BUFFER_INDEX = 1u << 5,
    BM_GPU_BUFFER_READBACK = 1u << 6
} BmGpuBufferUsage;

typedef enum BmBindingKind {
    BM_BINDING_UNIFORM = 0,
    BM_BINDING_STORAGE_READ = 1,
    BM_BINDING_STORAGE_READ_WRITE = 2,
    BM_BINDING_SAMPLED_TEXTURE = 3,
    BM_BINDING_STORAGE_TEXTURE = 4,
    BM_BINDING_SAMPLER = 5
} BmBindingKind;

typedef enum BmShaderStageFlags {
    BM_STAGE_VERTEX = 1u << 0,
    BM_STAGE_FRAGMENT = 1u << 1,
    BM_STAGE_COMPUTE = 1u << 2
} BmShaderStageFlags;

typedef enum BmGpuStatus {
    BM_GPU_OK = 0,
    BM_GPU_ERR_INVALID_ARG = -1,
    BM_GPU_ERR_UNSUPPORTED = -2,
    BM_GPU_ERR_SHADER_INVALID = -3,
    BM_GPU_ERR_OUT_OF_MEMORY = -4,
    BM_GPU_ERR_DEVICE_LOST = -5
} BmGpuStatus;

typedef struct BmGpuBufferHandle {
    uint64_t id;
} BmGpuBufferHandle;

typedef struct BmGpuPipelineHandle {
    uint64_t id;
} BmGpuPipelineHandle;

typedef struct BmBindingDesc {
    uint32_t group;
    uint32_t binding;
    BmBindingKind kind;
    uint32_t visibility;
    uint32_t min_byte_size;
    uint8_t register_char;
    uint8_t reserved[3];
} BmBindingDesc;

typedef struct BmPipelineDesc {
    const char *label;
    const char *entry_point;
    const uint8_t *artifact_bytes;
    size_t artifact_len;
    const BmBindingDesc *bindings;
    size_t binding_count;
    uint32_t wg_x;
    uint32_t wg_y;
    uint32_t wg_z;
} BmPipelineDesc;

typedef struct BmDispatchDesc {
    BmGpuPipelineHandle pipeline;
    uint32_t groups_x;
    uint32_t groups_y;
    uint32_t groups_z;
    BmGpuBufferHandle uniform_buffer;
    BmGpuBufferHandle output_buffer;
    uint64_t uniform_offset;
    uint64_t output_offset;
    const BmBindingDesc *bindings;
    size_t binding_count;
} BmDispatchDesc;

typedef struct BmGpuVtable {
    BmGpuBackendKind backend;
    uint32_t abi_version;
    void *ctx;
    BmGpuStatus (*create_buffer)(
        void *ctx,
        uint64_t size_bytes,
        uint32_t usage_flags,
        BmGpuBufferHandle *out_handle
    );
    void (*destroy_buffer)(void *ctx, BmGpuBufferHandle handle);
    BmGpuStatus (*write_buffer)(
        void *ctx,
        BmGpuBufferHandle handle,
        uint64_t offset,
        const void *data,
        size_t len
    );
    BmGpuStatus (*read_buffer)(
        void *ctx,
        BmGpuBufferHandle handle,
        uint64_t offset,
        void *out_data,
        size_t len
    );
    BmGpuStatus (*create_pipeline)(
        void *ctx,
        const BmPipelineDesc *desc,
        BmGpuPipelineHandle *out_handle
    );
    void (*destroy_pipeline)(void *ctx, BmGpuPipelineHandle handle);
    BmGpuStatus (*dispatch)(void *ctx, const BmDispatchDesc *desc);
    BmGpuStatus (*submit_and_wait)(void *ctx);
    void (*destroy)(void *ctx);
} BmGpuVtable;

#ifdef __cplusplus
}
#endif

#endif
