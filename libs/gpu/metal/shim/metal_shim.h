#pragma once
// blood-metal C ABI: a narrow, handle-based surface over Apple Metal for Blood.
// Every entry point returns BM_OK (0) on success unless noted; handles are opaque 64-bit tokens.

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

enum {
    BM_OK = 0,
    BM_ERR_NO_DEVICE = 1,
    BM_ERR_COMPILE = 2,
    BM_ERR_API = 3,
    BM_ERR_RANGE = 4,
    BM_ERR_COMMAND = 5,
    BM_ERR_INVALID = 6,
    BM_ERR_UNSUPPORTED = 7,
};

enum {
    BM_STORAGE_SHARED = 0,
    BM_STORAGE_PRIVATE = 1,
    BM_STORAGE_MANAGED = 2,
};

enum {
    BM_TEX_USAGE_SHADER_READ = 1,
    BM_TEX_USAGE_SHADER_WRITE = 2,
    BM_TEX_USAGE_RENDER_TARGET = 4,
};

enum {
    BM_FORMAT_RGBA8_UNORM = 0,
    BM_FORMAT_R32_FLOAT = 1,
    BM_FORMAT_RGBA16_FLOAT = 2,
    BM_FORMAT_RGBA32_FLOAT = 3,
    BM_FORMAT_BGRA8_UNORM = 4,
    BM_FORMAT_R16_FLOAT = 5,
    BM_FORMAT_RG16_FLOAT = 6,
    BM_FORMAT_DEPTH32_FLOAT = 7,
    BM_FORMAT_BGRA8_UNORM_SRGB = 8,
    BM_FORMAT_RGBA8_UNORM_SRGB = 9,
    BM_FORMAT_R8_UNORM = 10,
    BM_FORMAT_RG8_UNORM = 11,
};

enum {
    BM_MIP_FILTER_NEAREST = 0,
    BM_MIP_FILTER_LINEAR = 1,
    BM_MIP_FILTER_NONE = 2,
};

enum {
    BM_DEPTH_COMPARE_ALWAYS = 0,
    BM_DEPTH_COMPARE_LESS = 1,
    BM_DEPTH_COMPARE_LESS_EQUAL = 2,
    BM_DEPTH_COMPARE_GREATER = 3,
    BM_DEPTH_COMPARE_GREATER_EQUAL = 4,
};

enum {
    BM_BLEND_OPAQUE = 0,
    BM_BLEND_ALPHA = 1,
    BM_BLEND_PREMULTIPLIED_ALPHA = 2,
    BM_BLEND_ADDITIVE = 3,
    BM_BLEND_COVER = 4,
    BM_BLEND_TINT = 5,
    BM_BLEND_SHADE = 6,
    BM_BLEND_PEAK = 7,
    BM_BLEND_STRAIGHT = 8,
};

enum {
    BM_LOAD_DONT_CARE = 0,
    BM_LOAD_LOAD = 1,
    BM_LOAD_CLEAR = 2,
};

enum {
    BM_STORE_DONT_CARE = 0,
    BM_STORE_STORE = 1,
    BM_STORE_MULTISAMPLE_RESOLVE = 2,
};

enum {
    BM_CULL_NONE = 0,
    BM_CULL_FRONT = 1,
    BM_CULL_BACK = 2,
};

enum {
    BM_PRIM_POINT = 0,
    BM_PRIM_LINE = 1,
    BM_PRIM_LINE_STRIP = 2,
    BM_PRIM_TRIANGLE = 3,
    BM_PRIM_TRIANGLE_STRIP = 4,
};

enum {
    BM_INDEX_UINT16 = 0,
    BM_INDEX_UINT32 = 1,
};

enum {
    BM_USAGE_READ = 1,
    BM_USAGE_WRITE = 2,
    BM_USAGE_SAMPLE = 4,
};

enum {
    BM_FUNCTION_CONSTANT_BOOL = 0,
    BM_FUNCTION_CONSTANT_UINT = 1,
    BM_FUNCTION_CONSTANT_INT = 2,
    BM_FUNCTION_CONSTANT_FLOAT = 3,
};

enum {
    BM_BARRIER_BUFFERS = 1,
    BM_BARRIER_TEXTURES = 2,
};

// Copies this thread's last error message (UTF-8) into `buf`, returns its full length.
uint64_t bm_last_error(uint8_t *buf, size_t len);

// Device
int32_t bm_device_system_default(uint64_t *out_device);
uint64_t bm_device_name(uint64_t device, uint8_t *buf, size_t len);
int32_t bm_device_has_unified_memory(uint64_t device);
uint64_t bm_device_recommended_working_set(uint64_t device);
// Family codes: 0..10 = Apple1..Apple11, 11 = Mac2, 12..14 = Common1..Common3, 15 = Metal3, 16 = Metal4
int32_t bm_device_supports_family(uint64_t device, uint32_t family);
// 0 = Tier1, 1 = Tier2
uint32_t bm_device_argument_buffer_tier(uint64_t device);
uint64_t bm_device_max_buffer_length(uint64_t device);
uint64_t bm_device_current_allocated_size(uint64_t device);
int32_t bm_device_supports_residency_sets(uint64_t device);

// Resources
int32_t bm_device_new_buffer(uint64_t device, uint64_t length, uint64_t *out_buffer);
int32_t bm_device_new_buffer_mode(uint64_t device, uint64_t length, uint32_t storage, uint64_t *out_buffer);
// Wraps caller-owned page-aligned host memory. The host must keep `ptr` alive while the buffer exists.
int32_t bm_device_new_buffer_no_copy(uint64_t device, uint64_t ptr, uint64_t length, uint32_t storage, uint64_t *out_buffer);
uint32_t bm_buffer_storage_mode(uint64_t buffer);
uint64_t bm_buffer_contents_ptr(uint64_t buffer);
int32_t bm_device_new_queue(uint64_t device, uint64_t *out_queue);
int32_t bm_device_new_library(uint64_t device, const uint8_t *source, size_t source_len, uint64_t *out_library);
int32_t bm_device_new_library_with_options(
    uint64_t device, const uint8_t *source, size_t source_len, uint64_t options, uint64_t *out_library);
int32_t bm_device_new_library_from_file(uint64_t device, const uint8_t *path, size_t path_len, uint64_t *out_library);
int32_t bm_device_new_library_from_bytes(uint64_t device, const uint8_t *data, size_t data_len, uint64_t *out_library);
int32_t bm_library_new_function(uint64_t library, const uint8_t *name, size_t name_len, uint64_t *out_function);
// Specializes a function with indexed scalar constants. `constants` contains little-endian
// 16-byte records [index: u32, type: u32, value: u64] where type is a BM_FUNCTION_CONSTANT_*
// code and value holds 32 value bits (0/1 for bool) with the upper 32 bits zero. Indices must
// be unique, < 65536, and declared by the function's reflection; declared types must match.
// All records are validated before any value is applied. Optional constants may be omitted.
int32_t bm_library_new_function_with_constants(
    uint64_t library,
    const uint8_t *name, size_t name_len,
    const uint8_t *constants, size_t constants_len,
    uint64_t *out_function);
int32_t bm_device_new_pipeline(uint64_t device, uint64_t function, uint64_t *out_pipeline);
int32_t bm_library_new_pipeline_cache(uint64_t library, uint64_t *out_cache);
int32_t bm_pipeline_cache_get(uint64_t cache, const uint8_t *name, size_t name_len, uint64_t *out_pipeline);
uint64_t bm_pipeline_cache_count(uint64_t cache);
uint64_t bm_pipeline_max_threads(uint64_t pipeline);
uint64_t bm_pipeline_thread_execution_width(uint64_t pipeline);

// Compile options: language versions 0=3.0, 1=3.1, 2=3.2, 3=4.0, 4=4.1
uint64_t bm_compile_options_new(void);
void bm_compile_options_set_fast_math(uint64_t options, int32_t enabled);
int32_t bm_compile_options_set_language_version(uint64_t options, uint32_t version);

// Heaps
int32_t bm_device_new_heap(uint64_t device, uint64_t size, uint64_t *out_heap);
int32_t bm_device_new_heap_mode(uint64_t device, uint64_t size, uint32_t storage, uint64_t *out_heap);
uint64_t bm_heap_size(uint64_t heap);
uint64_t bm_heap_used_size(uint64_t heap);
uint64_t bm_heap_max_available_size(uint64_t heap);
int32_t bm_heap_new_buffer(uint64_t heap, uint64_t length, uint64_t *out_buffer);

// Buffers
uint64_t bm_buffer_length(uint64_t buffer);
int32_t bm_buffer_write(uint64_t buffer, uint64_t offset, const uint8_t *src, size_t len);
int32_t bm_buffer_read(uint64_t buffer, uint64_t offset, uint8_t *dst, size_t len);
int32_t bm_buffer_write_u16(uint64_t buffer, uint64_t elem_offset, const uint16_t *src, size_t count);
int32_t bm_buffer_read_u16(uint64_t buffer, uint64_t elem_offset, uint16_t *dst, size_t count);
int32_t bm_buffer_write_f32(uint64_t buffer, uint64_t elem_offset, const float *src, size_t count);
int32_t bm_buffer_read_f32(uint64_t buffer, uint64_t elem_offset, float *dst, size_t count);

// Textures (2D): format 0=RGBA8Unorm, 1=R32Float, 2=RGBA16Float, 3=RGBA32Float, 4=BGRA8Unorm, 5=R16Float, 6=RG16Float
int32_t bm_device_new_texture_2d(uint64_t device, uint64_t width, uint64_t height, uint32_t format, uint64_t *out_texture);
int32_t bm_device_new_texture_2d_mode(
    uint64_t device, uint64_t width, uint64_t height, uint32_t format, uint32_t storage, uint64_t *out_texture);
uint64_t bm_texture_width(uint64_t texture);
uint64_t bm_texture_height(uint64_t texture);
uint64_t bm_texture_byte_size(uint64_t texture);
uint32_t bm_texture_storage_mode(uint64_t texture);
int32_t bm_texture_replace_bytes(uint64_t texture, const uint8_t *src, size_t len);
int32_t bm_texture_read_bytes(uint64_t texture, uint8_t *dst, size_t len);
int32_t bm_encoder_set_texture(uint64_t encoder, uint64_t index, uint64_t texture);

// Samplers: filter 0=nearest 1=linear; address 0=clamp_to_edge 1=repeat 2=mirror
int32_t bm_device_new_sampler(uint64_t device, uint32_t filter, uint32_t address_mode, uint64_t *out_sampler);
int32_t bm_encoder_set_sampler(uint64_t encoder, uint64_t index, uint64_t sampler);

// Events
int32_t bm_device_new_event(uint64_t device, uint64_t *out_event);
int32_t bm_device_new_shared_event(uint64_t device, uint64_t *out_event);
uint64_t bm_shared_event_signaled_value(uint64_t event);
void bm_shared_event_set_signaled_value(uint64_t event, uint64_t value);
int32_t bm_shared_event_wait_until(uint64_t event, uint64_t value, uint64_t timeout_ms);
int32_t bm_cb_encode_signal_event(uint64_t cb, uint64_t event, uint64_t value);
int32_t bm_cb_encode_wait_event(uint64_t cb, uint64_t event, uint64_t value);

// Argument buffers: entries are 5 little-endian u32 values each:
//   kind (0=pointer, 1=texture, 2=sampler), access (0=read, 1=read_write, 2=write),
//   index, array_length (0 or 1 = non-array), texture_type (0=2D)
int32_t bm_device_new_argument_encoder(
    uint64_t device, const uint8_t *entries, size_t entries_bytes, uint64_t *out_encoder);
// `entries_bytes` is the byte length of the packed descriptor array (20 bytes per descriptor).
uint64_t bm_argument_encoder_encoded_length(uint64_t encoder);
uint64_t bm_argument_encoder_alignment(uint64_t encoder);
int32_t bm_argument_encoder_set_argument_buffer(uint64_t encoder, uint64_t buffer, uint64_t offset);
int32_t bm_argument_encoder_set_buffer(uint64_t encoder, uint64_t index, uint64_t buffer, uint64_t offset);
int32_t bm_argument_encoder_set_texture(uint64_t encoder, uint64_t index, uint64_t texture);
int32_t bm_argument_encoder_set_sampler(uint64_t encoder, uint64_t index, uint64_t sampler);
int32_t bm_encoder_set_argument_buffer(uint64_t encoder, uint64_t buffer, uint64_t offset, uint64_t index);

// Residency sets
int32_t bm_device_new_residency_set(uint64_t device, uint64_t *out_set);
int32_t bm_residency_set_add_buffer(uint64_t set, uint64_t buffer);
int32_t bm_residency_set_commit(uint64_t set);
int32_t bm_residency_set_request(uint64_t set);
int32_t bm_residency_set_end(uint64_t set);
uint64_t bm_residency_set_allocation_count(uint64_t set);
int32_t bm_queue_add_residency_set(uint64_t queue, uint64_t set);
int32_t bm_queue_remove_residency_set(uint64_t queue, uint64_t set);

// Command encoding
int32_t bm_queue_new_command_buffer(uint64_t queue, uint64_t *out_cb);
int32_t bm_queue_new_command_buffer_unretained(uint64_t queue, uint64_t *out_cb);
int32_t bm_queue_new_command_buffer_with_descriptor(uint64_t queue, int32_t retained, uint64_t *out_cb);
int32_t bm_cb_new_compute_encoder(uint64_t cb, uint64_t *out_encoder);
int32_t bm_cb_new_blit_encoder(uint64_t cb, uint64_t *out_blit);
int32_t bm_encoder_set_pipeline(uint64_t encoder, uint64_t pipeline);
// scope is one of BM_BARRIER_BUFFERS | BM_BARRIER_TEXTURES (nonzero, no other bits).
int32_t bm_encoder_memory_barrier(uint64_t encoder, uint32_t scope);
int32_t bm_encoder_set_buffer(uint64_t encoder, uint64_t index, uint64_t buffer, uint64_t offset);
// Consecutive slots; pairs is [buffer0, byte_offset0, ...], count in uint64_t words.
int32_t bm_encoder_set_buffers(uint64_t encoder, uint64_t first, const uint64_t *pairs, size_t count);
int32_t bm_encoder_set_bytes(uint64_t encoder, uint64_t index, const uint8_t *src, size_t len);
int32_t bm_encoder_set_u32s(uint64_t encoder, uint64_t index, const uint32_t *src, size_t count);
int32_t bm_encoder_set_u64s(uint64_t encoder, uint64_t index, const uint64_t *src, size_t count);
int32_t bm_encoder_dispatch(
    uint64_t encoder,
    uint64_t gx, uint64_t gy, uint64_t gz,
    uint64_t tx, uint64_t ty, uint64_t tz);
int32_t bm_encoder_dispatch_threads(
    uint64_t encoder,
    uint64_t gx, uint64_t gy, uint64_t gz,
    uint64_t tx, uint64_t ty, uint64_t tz);
int32_t bm_encoder_set_threadgroup_memory_length(uint64_t encoder, uint64_t index, uint64_t length);
int32_t bm_encoder_use_buffer(uint64_t encoder, uint64_t buffer, uint32_t usage);
int32_t bm_encoder_use_texture(uint64_t encoder, uint64_t texture, uint32_t usage);
int32_t bm_encoder_use_heap(uint64_t encoder, uint64_t heap);
int32_t bm_encoder_end(uint64_t encoder);

// Blit encoder
int32_t bm_blit_fill_buffer(uint64_t blit, uint64_t buffer, uint64_t offset, uint64_t length, uint8_t value);
int32_t bm_blit_copy_buffer(
    uint64_t blit, uint64_t src, uint64_t src_offset, uint64_t dst, uint64_t dst_offset, uint64_t length);
int32_t bm_blit_copy_buffer_to_texture(
    uint64_t blit, uint64_t buffer, uint64_t buffer_offset, uint64_t bytes_per_row, uint64_t bytes_per_image,
    uint64_t texture, uint64_t width, uint64_t height);
int32_t bm_blit_copy_texture_to_buffer(
    uint64_t blit, uint64_t texture, uint64_t buffer, uint64_t buffer_offset, uint64_t bytes_per_row,
    uint64_t bytes_per_image, uint64_t width, uint64_t height);
int32_t bm_blit_end(uint64_t blit);

// Debug labels, debug groups, signposts and kernel timing
int32_t bm_queue_set_label(uint64_t queue, const uint8_t *label, size_t len);
int32_t bm_cb_set_label(uint64_t cb, const uint8_t *label, size_t len);
int32_t bm_encoder_set_label(uint64_t encoder, const uint8_t *label, size_t len);
int32_t bm_encoder_insert_debug_signpost(uint64_t encoder, const uint8_t *label, size_t len);
int32_t bm_encoder_push_debug_group(uint64_t encoder, const uint8_t *label, size_t len);
int32_t bm_encoder_pop_debug_group(uint64_t encoder);
int32_t bm_cb_push_debug_group(uint64_t cb, const uint8_t *label, size_t len);
int32_t bm_cb_pop_debug_group(uint64_t cb);
uint64_t bm_cb_kernel_time_ns(uint64_t cb);

// Command buffer completion
int32_t bm_cb_commit(uint64_t cb);
int32_t bm_cb_wait(uint64_t cb);
int32_t bm_cb_wait_until_scheduled(uint64_t cb);
int32_t bm_cb_add_completed_counter(uint64_t cb, uint64_t counter_addr);
int32_t bm_cb_add_completed_buffer(uint64_t cb, uint64_t buffer);
int32_t bm_buffer_counter_value(uint64_t buffer, uint64_t *out_value);
int32_t bm_cb_status(uint64_t cb);
uint64_t bm_cb_gpu_time_ns(uint64_t cb);
uint64_t bm_cb_error(uint64_t cb, uint8_t *buf, size_t len);

// Extended textures & mipmaps
int32_t bm_device_new_texture_2d_ex(
    uint64_t device,
    uint64_t width, uint64_t height,
    uint32_t mip_levels, uint32_t sample_count,
    uint32_t format, uint32_t usage, uint32_t storage,
    uint64_t *out_texture);
int32_t bm_device_new_texture_3d(
    uint64_t device,
    uint64_t width, uint64_t height, uint64_t depth,
    uint32_t mip_levels,
    uint32_t format, uint32_t usage, uint32_t storage,
    uint64_t *out_texture);
int32_t bm_texture_new_view(
    uint64_t texture, uint32_t base_mip, uint32_t mip_count, uint64_t *out_view);
uint64_t bm_texture_mip_levels(uint64_t texture);
uint64_t bm_texture_sample_count(uint64_t texture);
int32_t bm_texture_replace_region(
    uint64_t texture,
    uint64_t x, uint64_t y, uint64_t width, uint64_t height,
    uint32_t mip_level, uint64_t bytes_per_row,
    const uint8_t *src, size_t len);
int32_t bm_blit_generate_mipmaps(uint64_t blit, uint64_t texture);
int32_t bm_blit_copy_texture(
    uint64_t blit,
    uint64_t src, uint32_t src_level, uint64_t src_x, uint64_t src_y,
    uint64_t dst, uint32_t dst_level, uint64_t dst_x, uint64_t dst_y,
    uint64_t width, uint64_t height);

// Extended samplers (min/mag: 0=nearest, 1=linear; mip: 0=nearest, 1=linear, 2=none; max_anisotropy: 1..=16)
int32_t bm_device_new_sampler_ex(
    uint64_t device,
    uint32_t min_filter, uint32_t mag_filter, uint32_t mip_filter,
    uint32_t address_s, uint32_t address_t,
    uint32_t max_anisotropy,
    uint64_t *out_sampler);
int32_t bm_device_new_sampler_3d(
    uint64_t device,
    uint32_t min_filter, uint32_t mag_filter, uint32_t mip_filter,
    uint32_t address_s, uint32_t address_t, uint32_t address_r,
    uint32_t max_anisotropy,
    uint64_t *out_sampler);

// Depth/stencil state & render pipelines
int32_t bm_device_new_depth_stencil_state(
    uint64_t device, uint32_t compare, int32_t depth_write_enabled, uint64_t *out_state);
int32_t bm_device_new_render_pipeline(
    uint64_t device,
    uint64_t vs_fn, uint64_t fs_fn,
    const uint32_t *color_formats, size_t color_count,
    uint32_t depth_format, uint32_t sample_count,
    uint32_t blend_mode, int32_t alpha_to_coverage,
    uint64_t *out_pipeline);
int32_t bm_device_new_render_pipeline_ex(
    uint64_t device,
    uint64_t vs_fn, uint64_t fs_fn,
    const uint32_t *color_formats, size_t color_count,
    uint32_t depth_format, uint32_t sample_count,
    const uint32_t *blend_modes, size_t blend_count,
    int32_t alpha_to_coverage,
    uint64_t *out_pipeline);

// Render pass & render command encoder
// `color_attachments` holds `1..=4` packed 8-word (64-byte) records:
//   [texture, resolve_texture (0=none), load_op, store_op, clear_r_f64_bits, clear_g_f64_bits, clear_b_f64_bits, clear_a_f64_bits]
// `depth_texture == 0` disables depth attachment.
int32_t bm_cb_new_render_encoder(
    uint64_t cb,
    const uint64_t *color_attachments, size_t color_words,
    uint64_t depth_texture, uint32_t depth_load_op, uint32_t depth_store_op, double clear_depth,
    uint64_t *out_encoder);
int32_t bm_render_set_pipeline(uint64_t encoder, uint64_t pipeline);
int32_t bm_render_set_depth_stencil_state(uint64_t encoder, uint64_t state);
int32_t bm_render_set_cull_mode(uint64_t encoder, uint32_t cull_mode);
int32_t bm_render_set_viewport(
    uint64_t encoder, double x, double y, double width, double height, double znear, double zfar);
int32_t bm_render_set_scissor(uint64_t encoder, uint64_t x, uint64_t y, uint64_t width, uint64_t height);
int32_t bm_render_set_vertex_buffer(uint64_t encoder, uint64_t index, uint64_t buffer, uint64_t offset);
int32_t bm_render_set_fragment_buffer(uint64_t encoder, uint64_t index, uint64_t buffer, uint64_t offset);
int32_t bm_render_set_vertex_bytes(uint64_t encoder, uint64_t index, const uint8_t *src, size_t len);
int32_t bm_render_set_fragment_bytes(uint64_t encoder, uint64_t index, const uint8_t *src, size_t len);
int32_t bm_render_set_fragment_texture(uint64_t encoder, uint64_t index, uint64_t texture);
int32_t bm_render_set_fragment_sampler(uint64_t encoder, uint64_t index, uint64_t sampler);
int32_t bm_render_set_vertex_texture(uint64_t encoder, uint64_t index, uint64_t texture);
int32_t bm_render_set_vertex_sampler(uint64_t encoder, uint64_t index, uint64_t sampler);
int32_t bm_render_set_front_facing_winding(uint64_t encoder, uint32_t winding);
int32_t bm_render_draw(
    uint64_t encoder, uint32_t prim_type, uint64_t vertex_start, uint64_t vertex_count, uint64_t instance_count);
int32_t bm_render_draw_instanced(
    uint64_t encoder, uint32_t prim_type, uint64_t vertex_start, uint64_t vertex_count,
    uint64_t instance_count, uint64_t base_instance);
int32_t bm_render_draw_indexed(
    uint64_t encoder, uint32_t prim_type, uint64_t index_count, uint32_t index_type,
    uint64_t index_buffer, uint64_t index_buffer_offset, uint64_t instance_count);
int32_t bm_render_draw_indexed_instanced(
    uint64_t encoder, uint32_t prim_type, uint64_t index_count, uint32_t index_type,
    uint64_t index_buffer, uint64_t index_buffer_offset,
    uint64_t instance_count, int64_t base_vertex, uint64_t base_instance);
int32_t bm_render_end(uint64_t encoder);

// CAMetalLayer swapchain (headless-safe)
int32_t bm_layer_new(uint64_t device, uint32_t format, uint64_t *out_layer);
int32_t bm_layer_create_from_ptr(uint64_t layer_ptr, uint64_t *out_layer);
int32_t bm_layer_set_device(uint64_t layer, uint64_t device);
int32_t bm_layer_set_pixel_format(uint64_t layer, uint32_t format);
int32_t bm_layer_set_drawable_size(uint64_t layer, double width, double height);
int32_t bm_layer_next_drawable(uint64_t layer, uint64_t *out_drawable);
int32_t bm_drawable_texture(uint64_t drawable, uint64_t *out_texture);
int32_t bm_cb_present_drawable(uint64_t cb, uint64_t drawable);

// IOSurface zero-copy planar & BGRA8 surfaces
int32_t bm_iosurface_new_planar_nv12(uint64_t width, uint64_t height, int32_t full_range, uint64_t *out_surface);
int32_t bm_iosurface_new_bgra8(uint64_t width, uint64_t height, uint64_t *out_surface);
int32_t bm_iosurface_from_ptr(uint64_t surface_ptr, uint64_t *out_surface);
int32_t bm_iosurface_from_id(uint32_t global_id, uint64_t *out_surface);
uint32_t bm_iosurface_id(uint64_t surface);
uint64_t bm_iosurface_plane_count(uint64_t surface);
uint64_t bm_iosurface_plane_width(uint64_t surface, uint64_t plane);
uint64_t bm_iosurface_plane_height(uint64_t surface, uint64_t plane);
uint64_t bm_iosurface_plane_bytes_per_row(uint64_t surface, uint64_t plane);
int32_t bm_iosurface_lock(uint64_t surface, int32_t read_only);
int32_t bm_iosurface_unlock(uint64_t surface);
int32_t bm_iosurface_write_plane(uint64_t surface, uint64_t plane, const uint8_t *src, size_t len);
int32_t bm_iosurface_read_plane(uint64_t surface, uint64_t plane, uint8_t *dst, size_t len);
int32_t bm_device_new_texture_from_iosurface(
    uint64_t device, uint64_t surface, uint64_t plane,
    uint32_t format, uint64_t width, uint64_t height,
    uint64_t *out_texture);

// Capture
int32_t bm_capture_supported(void);
int32_t bm_device_start_capture(uint64_t device, const uint8_t *path, size_t path_len);
int32_t bm_stop_capture(void);

// Releases any handle returned by this library (device, queue, buffer, library, function, pipeline, cb, encoder,
// blit encoder, texture, sampler, heap, event, compile options, argument encoder, residency set).
void bm_release(uint64_t handle);

#ifdef __cplusplus
}
#endif
