// blood-metal Objective-C shim. Compiled with -fobjc-arc by the Blood package manifest.
// Handles are __bridge_retained object pointers; bm_release transfers ownership back to ARC.

#import <CoreFoundation/CoreFoundation.h>
#import <Foundation/Foundation.h>
#import <IOSurface/IOSurface.h>
#import <Metal/Metal.h>
#import <QuartzCore/CAMetalLayer.h>
#import <dispatch/dispatch.h>

#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "metal_shim.h"

static _Thread_local char bm_tls_error[1024] = {0};

static void bm_set_error(const char *msg) {
    if (msg == NULL || msg[0] == '\0') {
        bm_tls_error[0] = '\0';
        return;
    }
    size_t n = strlen(msg);
    if (n >= sizeof(bm_tls_error)) n = sizeof(bm_tls_error) - 1;
    memcpy(bm_tls_error, msg, n);
    bm_tls_error[n] = '\0';
}

static void bm_set_nserror(NSError *err, const char *fallback) {
    if (err != nil) {
        const char *desc = [[err localizedDescription] UTF8String];
        bm_set_error(desc != NULL ? desc : fallback);
    } else {
        bm_set_error(fallback);
    }
}

static uint64_t bm_keep(id obj) {
    if (obj == nil) return 0;
    return (uint64_t)(uintptr_t)(__bridge_retained void *)obj;
}

static size_t bm_copy_out(const char *src, uint8_t *buf, size_t len) {
    if (src == NULL) return 0;
    size_t n = strlen(src);
    if (buf != NULL && len > 0) {
        size_t c = n < len ? n : len;
        memcpy(buf, src, c);
    }
    return n;
}

uint64_t bm_last_error(uint8_t *buf, size_t len) {
    return bm_copy_out(bm_tls_error, buf, len);
}

int32_t bm_device_system_default(uint64_t *out_device) {
    if (out_device == NULL) {
        bm_set_error("bm_device_system_default: null out_device");
        return BM_ERR_INVALID;
    }
    *out_device = 0;
    @autoreleasepool {
        id<MTLDevice> dev = MTLCreateSystemDefaultDevice();
        if (dev == nil) {
            bm_set_error("no Metal device available");
            return BM_ERR_NO_DEVICE;
        }
        *out_device = bm_keep(dev);
    }
    return BM_OK;
}

uint64_t bm_device_name(uint64_t device, uint8_t *buf, size_t len) {
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) return 0;
        return bm_copy_out([[dev name] UTF8String], buf, len);
    }
}

int32_t bm_device_has_unified_memory(uint64_t device) {
    id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
    if (dev == nil) return -1;
    return [dev hasUnifiedMemory] ? 1 : 0;
}

uint64_t bm_device_recommended_working_set(uint64_t device) {
    id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
    if (dev == nil) return 0;
    return (uint64_t)[dev recommendedMaxWorkingSetSize];
}

int32_t bm_device_supports_family(uint64_t device, uint32_t family) {
    id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
    if (dev == nil) return -1;
    MTLGPUFamily f;
    switch (family) {
        case 0: f = MTLGPUFamilyApple1; break;
        case 1: f = MTLGPUFamilyApple2; break;
        case 2: f = MTLGPUFamilyApple3; break;
        case 3: f = MTLGPUFamilyApple4; break;
        case 4: f = MTLGPUFamilyApple5; break;
        case 5: f = MTLGPUFamilyApple6; break;
        case 6: f = MTLGPUFamilyApple7; break;
        case 7: f = MTLGPUFamilyApple8; break;
        case 8: f = MTLGPUFamilyApple9; break;
        // SDKs before macOS 26 do not name these two
        case 9: f = (MTLGPUFamily)1010; break;
        case 10: f = (MTLGPUFamily)1011; break;
        case 11: f = MTLGPUFamilyMac2; break;
        case 12: f = MTLGPUFamilyCommon1; break;
        case 13: f = MTLGPUFamilyCommon2; break;
        case 14: f = MTLGPUFamilyCommon3; break;
        case 15: f = MTLGPUFamilyMetal3; break;
        case 16: f = (MTLGPUFamily)5002; break;
        default:
            bm_set_error("unknown GPU family code");
            return -1;
    }
    return [dev supportsFamily:f] ? 1 : 0;
}

uint32_t bm_device_argument_buffer_tier(uint64_t device) {
    id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
    if (dev == nil) return 0;
    return (uint32_t)[dev argumentBuffersSupport];
}

uint64_t bm_device_max_buffer_length(uint64_t device) {
    id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
    if (dev == nil) return 0;
    return (uint64_t)[dev maxBufferLength];
}

uint64_t bm_device_current_allocated_size(uint64_t device) {
    id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
    if (dev == nil) return 0;
    return (uint64_t)[dev currentAllocatedSize];
}

int32_t bm_device_supports_residency_sets(uint64_t device) {
    id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
    if (dev == nil) return 0;
    if (![dev respondsToSelector:@selector(newResidencySetWithDescriptor:error:)]) return 0;
    // An older or virtual GPU has the method and still returns no set.
    @autoreleasepool {
        id<MTLResidencySet> set = [dev newResidencySetWithDescriptor:[[MTLResidencySetDescriptor alloc] init] error:nil];
        return set != nil ? 1 : 0;
    }
}

static MTLResourceOptions bm_storage_options(uint32_t storage) {
    return storage == BM_STORAGE_PRIVATE ? MTLResourceStorageModePrivate : MTLResourceStorageModeShared;
}

int32_t bm_device_new_buffer_mode(uint64_t device, uint64_t length, uint32_t storage, uint64_t *out_buffer) {
    if (out_buffer == NULL) {
        bm_set_error("bm_device_new_buffer: null out_buffer");
        return BM_ERR_INVALID;
    }
    *out_buffer = 0;
    if (storage != BM_STORAGE_SHARED && storage != BM_STORAGE_PRIVATE) {
        bm_set_error("unsupported buffer storage mode");
        return BM_ERR_RANGE;
    }
    if (length == 0) length = 1; // Metal rejects zero-length allocations; 1 byte keeps the handle valid.
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        id<MTLBuffer> buf = [dev newBufferWithLength:(NSUInteger)length
                                              options:bm_storage_options(storage)];
        if (buf == nil) {
            bm_set_error("newBufferWithLength failed");
            return BM_ERR_API;
        }
        *out_buffer = bm_keep(buf);
    }
    return BM_OK;
}

int32_t bm_device_new_buffer(uint64_t device, uint64_t length, uint64_t *out_buffer) {
    return bm_device_new_buffer_mode(device, length, BM_STORAGE_SHARED, out_buffer);
}

int32_t bm_device_new_buffer_no_copy(uint64_t device, uint64_t ptr, uint64_t length, uint32_t storage, uint64_t *out_buffer) {
    if (out_buffer == NULL) {
        bm_set_error("bm_device_new_buffer_no_copy: null out_buffer");
        return BM_ERR_INVALID;
    }
    *out_buffer = 0;
    if (ptr == 0 || length == 0) {
        bm_set_error("no-copy buffer requires a non-null pointer and nonzero length");
        return BM_ERR_RANGE;
    }
    if (storage != BM_STORAGE_SHARED && storage != BM_STORAGE_PRIVATE) {
        bm_set_error("unsupported buffer storage mode");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        void *raw = (void *)(uintptr_t)ptr;
        id<MTLBuffer> buf = [dev newBufferWithBytesNoCopy:raw
                                                   length:(NSUInteger)length
                                                  options:bm_storage_options(storage)
                                              deallocator:nil];
        if (buf == nil) {
            bm_set_error("newBufferWithBytesNoCopy failed (pointer/length alignment?)");
            return BM_ERR_API;
        }
        *out_buffer = bm_keep(buf);
    }
    return BM_OK;
}

uint32_t bm_buffer_storage_mode(uint64_t buffer) {
    id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
    if (buf == nil) return 0xFFFFFFFFu;
    return [buf storageMode] == MTLStorageModePrivate ? BM_STORAGE_PRIVATE : BM_STORAGE_SHARED;
}

uint64_t bm_buffer_contents_ptr(uint64_t buffer) {
    id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
    if (buf == nil) return 0;
    if ([buf storageMode] != MTLStorageModeShared) return 0;
    return (uint64_t)(uintptr_t)[buf contents];
}

int32_t bm_device_new_queue(uint64_t device, uint64_t *out_queue) {
    if (out_queue == NULL) {
        bm_set_error("bm_device_new_queue: null out_queue");
        return BM_ERR_INVALID;
    }
    *out_queue = 0;
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        id<MTLCommandQueue> q = [dev newCommandQueue];
        if (q == nil) {
            bm_set_error("newCommandQueue failed");
            return BM_ERR_API;
        }
        *out_queue = bm_keep(q);
    }
    return BM_OK;
}

int32_t bm_device_new_library(uint64_t device, const uint8_t *source, size_t source_len, uint64_t *out_library) {
    if (out_library == NULL) {
        bm_set_error("bm_device_new_library: null out_library");
        return BM_ERR_INVALID;
    }
    *out_library = 0;
    if (source == NULL) {
        bm_set_error("bm_device_new_library: null source");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        NSString *src = [[NSString alloc] initWithBytes:source length:source_len encoding:NSUTF8StringEncoding];
        if (src == nil) {
            bm_set_error("shader source is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        MTLCompileOptions *opts = [[MTLCompileOptions alloc] init];
        NSError *err = nil;
        id<MTLLibrary> lib = [dev newLibraryWithSource:src options:opts error:&err];
        if (lib == nil) {
            bm_set_nserror(err, "Metal shader compilation failed");
            return BM_ERR_COMPILE;
        }
        *out_library = bm_keep(lib);
    }
    return BM_OK;
}

int32_t bm_device_new_library_with_options(
    uint64_t device, const uint8_t *source, size_t source_len, uint64_t options, uint64_t *out_library) {
    if (out_library == NULL) {
        bm_set_error("bm_device_new_library_with_options: null out_library");
        return BM_ERR_INVALID;
    }
    *out_library = 0;
    if (source == NULL) {
        bm_set_error("bm_device_new_library_with_options: null source");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        MTLCompileOptions *opts = (__bridge MTLCompileOptions *)(void *)(uintptr_t)options;
        if (opts == nil) {
            bm_set_error("invalid compile options handle");
            return BM_ERR_INVALID;
        }
        NSString *src = [[NSString alloc] initWithBytes:source length:source_len encoding:NSUTF8StringEncoding];
        if (src == nil) {
            bm_set_error("shader source is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        NSError *err = nil;
        id<MTLLibrary> lib = [dev newLibraryWithSource:src options:opts error:&err];
        if (lib == nil) {
            bm_set_nserror(err, "Metal shader compilation failed");
            return BM_ERR_COMPILE;
        }
        *out_library = bm_keep(lib);
    }
    return BM_OK;
}

uint64_t bm_compile_options_new(void) {
    MTLCompileOptions *opts = [[MTLCompileOptions alloc] init];
    return bm_keep(opts);
}

void bm_compile_options_set_fast_math(uint64_t options, int32_t enabled) {
    MTLCompileOptions *opts = (__bridge MTLCompileOptions *)(void *)(uintptr_t)options;
    if (opts != nil) opts.mathMode = enabled ? MTLMathModeFast : MTLMathModeSafe;
}

int32_t bm_compile_options_set_language_version(uint64_t options, uint32_t version) {
    MTLCompileOptions *opts = (__bridge MTLCompileOptions *)(void *)(uintptr_t)options;
    if (opts == nil) {
        bm_set_error("invalid compile options handle");
        return BM_ERR_INVALID;
    }
    MTLLanguageVersion v;
    switch (version) {
        case 0: v = MTLLanguageVersion3_0; break;
        case 1: v = MTLLanguageVersion3_1; break;
        case 2: v = MTLLanguageVersion3_2; break;
        case 3:
            v = (MTLLanguageVersion)((4 << 16) + 0);
            break;
        case 4:
            v = (MTLLanguageVersion)((4 << 16) + 1);
            break;
        default:
            bm_set_error("unsupported Metal language version code");
            return BM_ERR_RANGE;
    }
    if (@available(macOS 26.0, *)) {
        opts.languageVersion = v;
        return BM_OK;
    }
    if (version >= 3) {
        bm_set_error("Metal 4.x language version requires macOS 26 or newer");
        return BM_ERR_UNSUPPORTED;
    }
    opts.languageVersion = v;
    return BM_OK;
}

int32_t bm_device_new_library_from_file(uint64_t device, const uint8_t *path, size_t path_len, uint64_t *out_library) {
    if (out_library == NULL) {
        bm_set_error("bm_device_new_library_from_file: null out_library");
        return BM_ERR_INVALID;
    }
    *out_library = 0;
    if (path == NULL || path_len == 0) {
        bm_set_error("bm_device_new_library_from_file: empty path");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        NSString *p = [[NSString alloc] initWithBytes:path length:path_len encoding:NSUTF8StringEncoding];
        if (p == nil) {
            bm_set_error("library path is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        NSError *err = nil;
        id<MTLLibrary> lib = [dev newLibraryWithURL:[NSURL fileURLWithPath:p] error:&err];
        if (lib == nil) {
            bm_set_nserror(err, "newLibraryWithURL failed");
            return BM_ERR_COMPILE;
        }
        *out_library = bm_keep(lib);
    }
    return BM_OK;
}

int32_t bm_device_new_library_from_bytes(uint64_t device, const uint8_t *data, size_t data_len, uint64_t *out_library) {
    if (out_library == NULL) {
        bm_set_error("bm_device_new_library_from_bytes: null out_library");
        return BM_ERR_INVALID;
    }
    *out_library = 0;
    if (data == NULL || data_len == 0) {
        bm_set_error("bm_device_new_library_from_bytes: empty data");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        NSData *ns = [NSData dataWithBytes:data length:data_len];
        dispatch_data_t dd = dispatch_data_create(ns.bytes, ns.length, dispatch_get_global_queue(QOS_CLASS_DEFAULT, 0), ^{
            (void)ns; // keep the NSData copy alive until the dispatch data is released
        });
        NSError *err = nil;
        id<MTLLibrary> lib = [dev newLibraryWithData:dd error:&err];
        if (lib == nil) {
            bm_set_nserror(err, "newLibraryWithData failed");
            return BM_ERR_COMPILE;
        }
        *out_library = bm_keep(lib);
    }
    return BM_OK;
}

int32_t bm_library_new_function(uint64_t library, const uint8_t *name, size_t name_len, uint64_t *out_function) {
    if (out_function == NULL) {
        bm_set_error("bm_library_new_function: null out_function");
        return BM_ERR_INVALID;
    }
    *out_function = 0;
    if (name == NULL || name_len == 0) {
        bm_set_error("bm_library_new_function: empty function name");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLLibrary> lib = (__bridge id<MTLLibrary>)(void *)(uintptr_t)library;
        if (lib == nil) {
            bm_set_error("invalid library handle");
            return BM_ERR_INVALID;
        }
        NSString *fn_name = [[NSString alloc] initWithBytes:name length:name_len encoding:NSUTF8StringEncoding];
        if (fn_name == nil) {
            bm_set_error("function name is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        id<MTLFunction> fn = [lib newFunctionWithName:fn_name];
        if (fn == nil) {
            bm_set_error("Metal function not found in library");
            return BM_ERR_API;
        }
        *out_function = bm_keep(fn);
    }
    return BM_OK;
}

static uint32_t bm_read_u32_le(const uint8_t *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static uint64_t bm_read_u64_le(const uint8_t *p) {
    return (uint64_t)bm_read_u32_le(p) | ((uint64_t)bm_read_u32_le(p + 4) << 32);
}

int32_t bm_library_new_function_with_constants(
    uint64_t library,
    const uint8_t *name, size_t name_len,
    const uint8_t *constants, size_t constants_len,
    uint64_t *out_function) {
    if (out_function == NULL) {
        bm_set_error("bm_library_new_function_with_constants: null out_function");
        return BM_ERR_INVALID;
    }
    *out_function = 0;
    if (name == NULL || name_len == 0) {
        bm_set_error("bm_library_new_function_with_constants: empty function name");
        return BM_ERR_INVALID;
    }
    if (constants == NULL && constants_len != 0) {
        bm_set_error("bm_library_new_function_with_constants: null constants");
        return BM_ERR_INVALID;
    }
    if (constants_len % 16 != 0) {
        bm_set_error("function constant records must be 16 bytes each");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLLibrary> lib = (__bridge id<MTLLibrary>)(void *)(uintptr_t)library;
        if (lib == nil) {
            bm_set_error("invalid library handle");
            return BM_ERR_INVALID;
        }
        NSString *fn_name = [[NSString alloc] initWithBytes:name length:name_len encoding:NSUTF8StringEncoding];
        if (fn_name == nil) {
            bm_set_error("function name is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        if (![[lib functionNames] containsObject:fn_name]) {
            bm_set_error("Metal function not found in library");
            return BM_ERR_API;
        }
        id<MTLFunction> base = [lib newFunctionWithName:fn_name];
        if (base == nil) {
            bm_set_error("Metal function not found in library");
            return BM_ERR_API;
        }
        NSDictionary<NSString *, MTLFunctionConstant *> *declared = [base functionConstantsDictionary];
        NSMutableDictionary<NSNumber *, MTLFunctionConstant *> *byIndex =
            [NSMutableDictionary dictionaryWithCapacity:declared.count];
        for (NSString *constantName in declared) {
            MTLFunctionConstant *constant = declared[constantName];
            if (constant.index < 65536u) {
                byIndex[@(constant.index)] = constant;
            }
        }
        size_t count = constants_len / 16;
        if (count > 65536u) {
            bm_set_error("too many function constant records");
            return BM_ERR_RANGE;
        }
        // Validate every record against reflection before applying any value.
        NSMutableSet<NSNumber *> *seen = [NSMutableSet set];
        for (size_t i = 0; i < count; ++i) {
            const uint8_t *rec = constants + i * 16;
            uint32_t index = bm_read_u32_le(rec);
            uint32_t kind = bm_read_u32_le(rec + 4);
            uint64_t raw = bm_read_u64_le(rec + 8);
            if (kind > BM_FUNCTION_CONSTANT_FLOAT) {
                bm_set_error("unknown function constant type code");
                return BM_ERR_INVALID;
            }
            if (raw > UINT32_MAX) {
                bm_set_error("function constant value must fit in 32 bits");
                return BM_ERR_RANGE;
            }
            uint32_t lo = (uint32_t)raw;
            if (kind == BM_FUNCTION_CONSTANT_BOOL && lo > 1u) {
                bm_set_error("bool function constant value must be 0 or 1");
                return BM_ERR_RANGE;
            }
            if (index >= 65536u) {
                bm_set_error("function constant index must be < 65536");
                return BM_ERR_RANGE;
            }
            NSNumber *key = @((NSUInteger)index);
            if ([seen containsObject:key]) {
                bm_set_error("duplicate function constant index");
                return BM_ERR_INVALID;
            }
            [seen addObject:key];
            MTLFunctionConstant *decl = byIndex[key];
            if (decl == nil) {
                bm_set_error("unknown function constant index");
                return BM_ERR_INVALID;
            }
            MTLDataType expected = MTLDataTypeBool;
            switch (kind) {
                case BM_FUNCTION_CONSTANT_BOOL: expected = MTLDataTypeBool; break;
                case BM_FUNCTION_CONSTANT_UINT: expected = MTLDataTypeUInt; break;
                case BM_FUNCTION_CONSTANT_INT: expected = MTLDataTypeInt; break;
                case BM_FUNCTION_CONSTANT_FLOAT: expected = MTLDataTypeFloat; break;
            }
            if (decl.type != expected) {
                if (decl.type == MTLDataTypeBool || decl.type == MTLDataTypeUInt ||
                    decl.type == MTLDataTypeInt || decl.type == MTLDataTypeFloat) {
                    bm_set_error("function constant type mismatch");
                } else {
                    bm_set_error("unsupported function constant type");
                }
                return BM_ERR_INVALID;
            }
        }
        MTLFunctionConstantValues *values = [[MTLFunctionConstantValues alloc] init];
        for (size_t i = 0; i < count; ++i) {
            const uint8_t *rec = constants + i * 16;
            uint32_t index = bm_read_u32_le(rec);
            uint32_t kind = bm_read_u32_le(rec + 4);
            uint32_t lo = (uint32_t)bm_read_u64_le(rec + 8);
            switch (kind) {
                case BM_FUNCTION_CONSTANT_BOOL: {
                    bool v = lo != 0;
                    [values setConstantValue:&v type:MTLDataTypeBool atIndex:(NSUInteger)index];
                    break;
                }
                case BM_FUNCTION_CONSTANT_UINT: {
                    uint32_t v = lo;
                    [values setConstantValue:&v type:MTLDataTypeUInt atIndex:(NSUInteger)index];
                    break;
                }
                case BM_FUNCTION_CONSTANT_INT: {
                    int32_t v = (int32_t)lo;
                    [values setConstantValue:&v type:MTLDataTypeInt atIndex:(NSUInteger)index];
                    break;
                }
                case BM_FUNCTION_CONSTANT_FLOAT: {
                    float v = 0.0f;
                    memcpy(&v, &lo, sizeof v);
                    [values setConstantValue:&v type:MTLDataTypeFloat atIndex:(NSUInteger)index];
                    break;
                }
            }
        }
        NSError *err = nil;
        id<MTLFunction> fn = [lib newFunctionWithName:fn_name constantValues:values error:&err];
        if (fn == nil) {
            bm_set_nserror(err, "newFunctionWithName:constantValues:error: failed");
            return BM_ERR_COMPILE;
        }
        *out_function = bm_keep(fn);
    }
    return BM_OK;
}

int32_t bm_device_new_pipeline(uint64_t device, uint64_t function, uint64_t *out_pipeline) {
    if (out_pipeline == NULL) {
        bm_set_error("bm_device_new_pipeline: null out_pipeline");
        return BM_ERR_INVALID;
    }
    *out_pipeline = 0;
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        id<MTLFunction> fn = (__bridge id<MTLFunction>)(void *)(uintptr_t)function;
        if (dev == nil || fn == nil) {
            bm_set_error("invalid device or function handle");
            return BM_ERR_INVALID;
        }
        NSError *err = nil;
        id<MTLComputePipelineState> pipe = [dev newComputePipelineStateWithFunction:fn error:&err];
        if (pipe == nil) {
            bm_set_nserror(err, "newComputePipelineStateWithFunction failed");
            return BM_ERR_COMPILE;
        }
        *out_pipeline = bm_keep(pipe);
    }
    return BM_OK;
}

// An explicit cache isolates libraries with identically named functions. It
// owns the library and one reference per compiled pipeline until release.
@interface BMPipelineCache : NSObject
@property(nonatomic, strong) id<MTLLibrary> library;
@property(nonatomic, strong) NSMutableDictionary<NSString *, id<MTLComputePipelineState>> *states;
@end
@implementation BMPipelineCache
@end

int32_t bm_library_new_pipeline_cache(uint64_t library, uint64_t *out_cache) {
    if (!out_cache) {
        bm_set_error("bm_library_new_pipeline_cache: null out_cache");
        return BM_ERR_INVALID;
    }
    *out_cache = 0;
    if (!library) {
        bm_set_error("invalid library handle");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        BMPipelineCache *cache = [BMPipelineCache new];
        cache.library = (__bridge id<MTLLibrary>)(void *)(uintptr_t)library;
        cache.states = [NSMutableDictionary new];
        *out_cache = bm_keep(cache);
    }
    return BM_OK;
}

int32_t bm_pipeline_cache_get(uint64_t handle, const uint8_t *name, size_t name_len, uint64_t *out_pipeline) {
    if (!out_pipeline) {
        bm_set_error("bm_pipeline_cache_get: null out_pipeline");
        return BM_ERR_INVALID;
    }
    *out_pipeline = 0;
    if (!handle || !name || !name_len) {
        bm_set_error("invalid pipeline cache or empty function name");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        BMPipelineCache *cache = (__bridge BMPipelineCache *)(void *)(uintptr_t)handle;
        NSString *key = [[NSString alloc] initWithBytes:name length:name_len encoding:NSUTF8StringEncoding];
        if (!key) {
            bm_set_error("function name is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        @synchronized(cache) {
            id<MTLComputePipelineState> state = cache.states[key];
            if (!state) {
                id<MTLFunction> fn = [cache.library newFunctionWithName:key];
                if (!fn) {
                    bm_set_error("Metal function not found in library");
                    return BM_ERR_API;
                }
                NSError *err = nil;
                state = [cache.library.device newComputePipelineStateWithFunction:fn error:&err];
                if (!state) {
                    bm_set_nserror(err, "newComputePipelineStateWithFunction failed");
                    return BM_ERR_COMPILE;
                }
                cache.states[key] = state;
            }
            *out_pipeline = bm_keep(state);
        }
    }
    return BM_OK;
}

uint64_t bm_pipeline_cache_count(uint64_t handle) {
    BMPipelineCache *cache = (__bridge BMPipelineCache *)(void *)(uintptr_t)handle;
    @synchronized(cache) {
        return cache.states.count;
    }
}

uint64_t bm_pipeline_max_threads(uint64_t pipeline) {
    id<MTLComputePipelineState> pipe = (__bridge id<MTLComputePipelineState>)(void *)(uintptr_t)pipeline;
    if (pipe == nil) return 0;
    return (uint64_t)[pipe maxTotalThreadsPerThreadgroup];
}

uint64_t bm_pipeline_thread_execution_width(uint64_t pipeline) {
    id<MTLComputePipelineState> pipe = (__bridge id<MTLComputePipelineState>)(void *)(uintptr_t)pipeline;
    if (pipe == nil) return 0;
    return (uint64_t)[pipe threadExecutionWidth];
}

uint64_t bm_buffer_length(uint64_t buffer) {
    id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
    if (buf == nil) return 0;
    return (uint64_t)[buf length];
}

static int32_t bm_buffer_check(uint64_t buffer, uint64_t offset, size_t len, id<MTLBuffer> *out_buf) {
    id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
    if (buf == nil) {
        bm_set_error("invalid buffer handle");
        return BM_ERR_INVALID;
    }
    if ([buf storageMode] != MTLStorageModeShared) {
        bm_set_error("buffer storage is private; CPU access unavailable");
        return BM_ERR_API;
    }
    uint64_t total = (uint64_t)[buf length];
    if (offset > total || len > total - offset) {
        bm_set_error("buffer access out of range");
        return BM_ERR_RANGE;
    }
    if ((uint8_t *)[buf contents] == NULL) {
        bm_set_error("buffer has no CPU-visible contents");
        return BM_ERR_API;
    }
    *out_buf = buf;
    return BM_OK;
}

int32_t bm_buffer_write(uint64_t buffer, uint64_t offset, const uint8_t *src, size_t len) {
    if (len == 0) return BM_OK;
    if (src == NULL) {
        bm_set_error("bm_buffer_write: null source");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLBuffer> buf = nil;
        int32_t rc = bm_buffer_check(buffer, offset, len, &buf);
        if (rc != BM_OK) return rc;
        memcpy((uint8_t *)[buf contents] + offset, src, len);
    }
    return BM_OK;
}

int32_t bm_buffer_read(uint64_t buffer, uint64_t offset, uint8_t *dst, size_t len) {
    if (len == 0) return BM_OK;
    if (dst == NULL) {
        bm_set_error("bm_buffer_read: null destination");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLBuffer> buf = nil;
        int32_t rc = bm_buffer_check(buffer, offset, len, &buf);
        if (rc != BM_OK) return rc;
        memcpy(dst, (const uint8_t *)[buf contents] + offset, len);
    }
    return BM_OK;
}

int32_t bm_buffer_write_u16(uint64_t buffer, uint64_t elem_offset, const uint16_t *src, size_t count) {
    if (elem_offset > UINT64_MAX / sizeof(*src) || count > SIZE_MAX / sizeof(*src)) {
        bm_set_error("bm_buffer_write_u16: element offset or count overflow");
        return BM_ERR_RANGE;
    }
    return bm_buffer_write(buffer, elem_offset * sizeof(*src), (const uint8_t *)src, count * sizeof(*src));
}

int32_t bm_buffer_read_u16(uint64_t buffer, uint64_t elem_offset, uint16_t *dst, size_t count) {
    if (elem_offset > UINT64_MAX / sizeof(*dst) || count > SIZE_MAX / sizeof(*dst)) {
        bm_set_error("bm_buffer_read_u16: element offset or count overflow");
        return BM_ERR_RANGE;
    }
    return bm_buffer_read(buffer, elem_offset * sizeof(*dst), (uint8_t *)dst, count * sizeof(*dst));
}

int32_t bm_buffer_write_f32(uint64_t buffer, uint64_t elem_offset, const float *src, size_t count) {
    if (elem_offset > (UINT64_MAX / sizeof(float))) {
        bm_set_error("bm_buffer_write_f32: element offset overflow");
        return BM_ERR_RANGE;
    }
    if (count > (SIZE_MAX / sizeof(float))) {
        bm_set_error("bm_buffer_write_f32: count overflow");
        return BM_ERR_RANGE;
    }
    return bm_buffer_write(buffer, elem_offset * sizeof(float), (const uint8_t *)src, count * sizeof(float));
}

int32_t bm_buffer_read_f32(uint64_t buffer, uint64_t elem_offset, float *dst, size_t count) {
    if (elem_offset > (UINT64_MAX / sizeof(float))) {
        bm_set_error("bm_buffer_read_f32: element offset overflow");
        return BM_ERR_RANGE;
    }
    if (count > (SIZE_MAX / sizeof(float))) {
        bm_set_error("bm_buffer_read_f32: count overflow");
        return BM_ERR_RANGE;
    }
    return bm_buffer_read(buffer, elem_offset * sizeof(float), (uint8_t *)dst, count * sizeof(float));
}

int32_t bm_queue_new_command_buffer(uint64_t queue, uint64_t *out_cb) {
    if (out_cb == NULL) {
        bm_set_error("bm_queue_new_command_buffer: null out_cb");
        return BM_ERR_INVALID;
    }
    *out_cb = 0;
    @autoreleasepool {
        id<MTLCommandQueue> q = (__bridge id<MTLCommandQueue>)(void *)(uintptr_t)queue;
        if (q == nil) {
            bm_set_error("invalid queue handle");
            return BM_ERR_INVALID;
        }
        id<MTLCommandBuffer> cb = [q commandBuffer];
        if (cb == nil) {
            bm_set_error("commandBuffer failed");
            return BM_ERR_API;
        }
        *out_cb = bm_keep(cb);
    }
    return BM_OK;
}

int32_t bm_queue_new_command_buffer_unretained(uint64_t queue, uint64_t *out_cb) {
    if (out_cb == NULL) {
        bm_set_error("bm_queue_new_command_buffer_unretained: null out_cb");
        return BM_ERR_INVALID;
    }
    *out_cb = 0;
    @autoreleasepool {
        id<MTLCommandQueue> q = (__bridge id<MTLCommandQueue>)(void *)(uintptr_t)queue;
        if (q == nil) {
            bm_set_error("invalid queue handle");
            return BM_ERR_INVALID;
        }
        id<MTLCommandBuffer> cb = [q commandBufferWithUnretainedReferences];
        if (cb == nil) {
            bm_set_error("commandBufferWithUnretainedReferences failed");
            return BM_ERR_API;
        }
        *out_cb = bm_keep(cb);
    }
    return BM_OK;
}

int32_t bm_queue_new_command_buffer_with_descriptor(uint64_t queue, int32_t retained, uint64_t *out_cb) {
    if (out_cb == NULL) {
        bm_set_error("bm_queue_new_command_buffer_with_descriptor: null out_cb");
        return BM_ERR_INVALID;
    }
    *out_cb = 0;
    @autoreleasepool {
        id<MTLCommandQueue> q = (__bridge id<MTLCommandQueue>)(void *)(uintptr_t)queue;
        if (q == nil) {
            bm_set_error("invalid queue handle");
            return BM_ERR_INVALID;
        }
        MTLCommandBufferDescriptor *desc = [[MTLCommandBufferDescriptor alloc] init];
        desc.retainedReferences = retained ? YES : NO;
        id<MTLCommandBuffer> cb = [q commandBufferWithDescriptor:desc];
        if (cb == nil) {
            bm_set_error("commandBufferWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_cb = bm_keep(cb);
    }
    return BM_OK;
}

int32_t bm_cb_new_blit_encoder(uint64_t cb, uint64_t *out_blit) {
    if (out_blit == NULL) {
        bm_set_error("bm_cb_new_blit_encoder: null out_blit");
        return BM_ERR_INVALID;
    }
    *out_blit = 0;
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        id<MTLBlitCommandEncoder> blit = [cmd blitCommandEncoder];
        if (blit == nil) {
            bm_set_error("blitCommandEncoder failed");
            return BM_ERR_API;
        }
        *out_blit = bm_keep(blit);
    }
    return BM_OK;
}

int32_t bm_cb_new_compute_encoder(uint64_t cb, uint64_t *out_encoder) {
    if (out_encoder == NULL) {
        bm_set_error("bm_cb_new_compute_encoder: null out_encoder");
        return BM_ERR_INVALID;
    }
    *out_encoder = 0;
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        id<MTLComputeCommandEncoder> enc = [cmd computeCommandEncoder];
        if (enc == nil) {
            bm_set_error("computeCommandEncoder failed");
            return BM_ERR_API;
        }
        *out_encoder = bm_keep(enc);
    }
    return BM_OK;
}

int32_t bm_encoder_set_pipeline(uint64_t encoder, uint64_t pipeline) {
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLComputePipelineState> pipe = (__bridge id<MTLComputePipelineState>)(void *)(uintptr_t)pipeline;
        if (enc == nil || pipe == nil) {
            bm_set_error("invalid encoder or pipeline handle");
            return BM_ERR_INVALID;
        }
        [enc setComputePipelineState:pipe];
    }
    return BM_OK;
}

int32_t bm_encoder_memory_barrier(uint64_t encoder, uint32_t scope) {
    if (scope == 0 || (scope & ~(uint32_t)(BM_BARRIER_BUFFERS | BM_BARRIER_TEXTURES)) != 0) {
        bm_set_error("barrier scope must be buffers (1), textures (2), or both (3)");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        if (@available(macOS 10.14, *)) {
            [enc memoryBarrierWithScope:(MTLBarrierScope)scope];
        } else {
            bm_set_error("compute memory barriers require macOS 10.14 or newer");
            return BM_ERR_UNSUPPORTED;
        }
    }
    return BM_OK;
}

int32_t bm_encoder_set_buffer(uint64_t encoder, uint64_t index, uint64_t buffer, uint64_t offset) {
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid encoder or buffer handle");
            return BM_ERR_INVALID;
        }
        if (index >= 31) {
            bm_set_error("buffer index must be < 31");
            return BM_ERR_RANGE;
        }
        if (offset > (uint64_t)[buf length]) {
            bm_set_error("buffer offset out of range");
            return BM_ERR_RANGE;
        }
        [enc setBuffer:buf offset:(NSUInteger)offset atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_encoder_set_buffers(uint64_t encoder, uint64_t first, const uint64_t *pairs, size_t count) {
    if (!count || count % 2 || first >= 31 || count / 2 > 31 - first) {
        bm_set_error("expected buffer/offset pairs within slots 0..30");
        return BM_ERR_RANGE;
    }
    if (!encoder || !pairs) {
        bm_set_error("invalid encoder or null bindings");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        // Borrow live handles for this synchronous call. Validate the entire
        // range before changing any slot, without retaining each buffer.
        __unsafe_unretained id<MTLBuffer> buffers[31];
        NSUInteger offsets[31];
        for (size_t i = 0; i < count / 2; ++i) {
            buffers[i] = (__bridge id<MTLBuffer>)(void *)(uintptr_t)pairs[2 * i];
            offsets[i] = pairs[2 * i + 1];
            if (!buffers[i]) {
                bm_set_error("invalid buffer handle");
                return BM_ERR_INVALID;
            }
            if (offsets[i] >= buffers[i].length) {
                bm_set_error("buffer offset out of range");
                return BM_ERR_RANGE;
            }
        }
        [enc setBuffers:buffers offsets:offsets withRange:NSMakeRange(first, count / 2)];
    }
    return BM_OK;
}

int32_t bm_encoder_set_bytes(uint64_t encoder, uint64_t index, const uint8_t *src, size_t len) {
    if (src == NULL && len > 0) {
        bm_set_error("bm_encoder_set_bytes: null source");
        return BM_ERR_INVALID;
    }
    if (len > 4096) {
        bm_set_error("setBytes supports at most 4096 bytes");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        if (index >= 31) {
            bm_set_error("buffer index must be < 31");
            return BM_ERR_RANGE;
        }
        [enc setBytes:src length:len atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_encoder_set_u32s(uint64_t encoder, uint64_t index, const uint32_t *src, size_t count) {
    if (!count || count > 4096 / sizeof(*src)) {
        bm_set_error("set_u32s requires 1..1024 elements");
        return BM_ERR_RANGE;
    }
    return bm_encoder_set_bytes(encoder, index, (const uint8_t *)src, count * sizeof(*src));
}

int32_t bm_encoder_set_u64s(uint64_t encoder, uint64_t index, const uint64_t *src, size_t count) {
    if (!count || count > 4096 / sizeof(*src)) {
        bm_set_error("set_u64s requires 1..512 elements");
        return BM_ERR_RANGE;
    }
    return bm_encoder_set_bytes(encoder, index, (const uint8_t *)src, count * sizeof(*src));
}

int32_t bm_encoder_dispatch(
    uint64_t encoder,
    uint64_t gx, uint64_t gy, uint64_t gz,
    uint64_t tx, uint64_t ty, uint64_t tz) {
    if (gx == 0 || gy == 0 || gz == 0 || tx == 0 || ty == 0 || tz == 0) {
        bm_set_error("threadgroup and grid dimensions must be nonzero");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        MTLSize groups = { (NSUInteger)gx, (NSUInteger)gy, (NSUInteger)gz };
        MTLSize threads = { (NSUInteger)tx, (NSUInteger)ty, (NSUInteger)tz };
        [enc dispatchThreadgroups:groups threadsPerThreadgroup:threads];
    }
    return BM_OK;
}

int32_t bm_encoder_end(uint64_t encoder) {
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        [enc endEncoding];
    }
    return BM_OK;
}

int32_t bm_cb_commit(uint64_t cb) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        [cmd commit];
    }
    return BM_OK;
}

int32_t bm_cb_status(uint64_t cb) {
    id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
    if (cmd == nil) return -1;
    return (int32_t)[cmd status];
}

uint64_t bm_cb_gpu_time_ns(uint64_t cb) {
    id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
    if (cmd == nil) return 0;
    CFTimeInterval start = [cmd GPUStartTime];
    CFTimeInterval end = [cmd GPUEndTime];
    if (start <= 0.0 || end <= start) return 0;
    return (uint64_t)((end - start) * 1.0e9);
}

uint64_t bm_cb_error(uint64_t cb, uint8_t *buf, size_t len) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) return 0;
        NSError *err = [cmd error];
        if (err == nil) return 0;
        return bm_copy_out([[err localizedDescription] UTF8String], buf, len);
    }
}

int32_t bm_cb_wait(uint64_t cb) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        [cmd waitUntilCompleted];
        MTLCommandBufferStatus st = [cmd status];
        if (st != MTLCommandBufferStatusCompleted) {
            NSError *err = [cmd error];
            bm_set_nserror(err, st == MTLCommandBufferStatusError ? "command buffer failed" : "command buffer did not complete");
            return BM_ERR_COMMAND;
        }
    }
    return BM_OK;
}

int32_t bm_device_new_heap_mode(uint64_t device, uint64_t size, uint32_t storage, uint64_t *out_heap) {
    if (out_heap == NULL) {
        bm_set_error("bm_device_new_heap: null out_heap");
        return BM_ERR_INVALID;
    }
    *out_heap = 0;
    if (size == 0) {
        bm_set_error("heap size must be nonzero");
        return BM_ERR_RANGE;
    }
    if (storage != BM_STORAGE_SHARED && storage != BM_STORAGE_PRIVATE) {
        bm_set_error("unsupported heap storage mode");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        MTLHeapDescriptor *desc = [[MTLHeapDescriptor alloc] init];
        desc.size = (NSUInteger)size;
        desc.storageMode = storage == BM_STORAGE_PRIVATE ? MTLStorageModePrivate : MTLStorageModeShared;
        id<MTLHeap> heap = [dev newHeapWithDescriptor:desc];
        if (heap == nil) {
            bm_set_error("newHeapWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_heap = bm_keep(heap);
    }
    return BM_OK;
}

int32_t bm_device_new_heap(uint64_t device, uint64_t size, uint64_t *out_heap) {
    return bm_device_new_heap_mode(device, size, BM_STORAGE_SHARED, out_heap);
}

uint64_t bm_heap_size(uint64_t heap) {
    id<MTLHeap> h = (__bridge id<MTLHeap>)(void *)(uintptr_t)heap;
    if (h == nil) return 0;
    return (uint64_t)[h size];
}

uint64_t bm_heap_used_size(uint64_t heap) {
    id<MTLHeap> h = (__bridge id<MTLHeap>)(void *)(uintptr_t)heap;
    if (h == nil) return 0;
    return (uint64_t)[h usedSize];
}

uint64_t bm_heap_max_available_size(uint64_t heap) {
    id<MTLHeap> h = (__bridge id<MTLHeap>)(void *)(uintptr_t)heap;
    if (h == nil) return 0;
    return (uint64_t)[h maxAvailableSizeWithAlignment:16];
}

int32_t bm_heap_new_buffer(uint64_t heap, uint64_t length, uint64_t *out_buffer) {
    if (out_buffer == NULL) {
        bm_set_error("bm_heap_new_buffer: null out_buffer");
        return BM_ERR_INVALID;
    }
    *out_buffer = 0;
    if (length == 0) length = 1;
    @autoreleasepool {
        id<MTLHeap> h = (__bridge id<MTLHeap>)(void *)(uintptr_t)heap;
        if (h == nil) {
            bm_set_error("invalid heap handle");
            return BM_ERR_INVALID;
        }
        MTLResourceOptions opts = [h storageMode] == MTLStorageModePrivate ? MTLResourceStorageModePrivate
                                                                               : MTLResourceStorageModeShared;
        id<MTLBuffer> buf = [h newBufferWithLength:(NSUInteger)length options:opts];
        if (buf == nil) {
            bm_set_error("heap buffer allocation failed (heap full?)");
            return BM_ERR_API;
        }
        *out_buffer = bm_keep(buf);
    }
    return BM_OK;
}

static BOOL bm_pixel_format_from_code(uint32_t format, MTLPixelFormat *out) {
    switch (format) {
        case BM_FORMAT_RGBA8_UNORM: *out = MTLPixelFormatRGBA8Unorm; return YES;
        case BM_FORMAT_R32_FLOAT: *out = MTLPixelFormatR32Float; return YES;
        case BM_FORMAT_RGBA16_FLOAT: *out = MTLPixelFormatRGBA16Float; return YES;
        case BM_FORMAT_RGBA32_FLOAT: *out = MTLPixelFormatRGBA32Float; return YES;
        case BM_FORMAT_BGRA8_UNORM: *out = MTLPixelFormatBGRA8Unorm; return YES;
        case BM_FORMAT_R16_FLOAT: *out = MTLPixelFormatR16Float; return YES;
        case BM_FORMAT_RG16_FLOAT: *out = MTLPixelFormatRG16Float; return YES;
        case BM_FORMAT_DEPTH32_FLOAT: *out = MTLPixelFormatDepth32Float; return YES;
        case BM_FORMAT_BGRA8_UNORM_SRGB: *out = MTLPixelFormatBGRA8Unorm_sRGB; return YES;
        case BM_FORMAT_RGBA8_UNORM_SRGB: *out = MTLPixelFormatRGBA8Unorm_sRGB; return YES;
        case BM_FORMAT_R8_UNORM: *out = MTLPixelFormatR8Unorm; return YES;
        case BM_FORMAT_RG8_UNORM: *out = MTLPixelFormatRG8Unorm; return YES;
        default: return NO;
    }
}

static BOOL bm_is_depth_format(MTLPixelFormat pf) {
    return pf == MTLPixelFormatDepth32Float;
}

static NSUInteger bm_bpp_for_pixel_format(MTLPixelFormat pf) {
    switch (pf) {
        case MTLPixelFormatRGBA8Unorm:
        case MTLPixelFormatRGBA8Unorm_sRGB:
        case MTLPixelFormatBGRA8Unorm:
        case MTLPixelFormatBGRA8Unorm_sRGB:
        case MTLPixelFormatR32Float:
        case MTLPixelFormatDepth32Float:
        case MTLPixelFormatRG16Float:
            return 4;
        case MTLPixelFormatR8Unorm:
            return 1;
        case MTLPixelFormatRG8Unorm:
        case MTLPixelFormatR16Float:
            return 2;
        case MTLPixelFormatRGBA16Float:
            return 8;
        case MTLPixelFormatRGBA32Float:
            return 16;
        default:
            return 0;
    }
}

static uint64_t bm_texture_bytes_n(uint64_t tex) {
    id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)tex;
    if (t == nil) return 0;
    NSUInteger bpp = bm_bpp_for_pixel_format([t pixelFormat]);
    return (uint64_t)[t width] * (uint64_t)[t height] * (uint64_t)bpp;
}

int32_t bm_device_new_texture_2d_mode(
    uint64_t device, uint64_t width, uint64_t height, uint32_t format, uint32_t storage, uint64_t *out_texture) {
    if (out_texture == NULL) {
        bm_set_error("bm_device_new_texture_2d: null out_texture");
        return BM_ERR_INVALID;
    }
    *out_texture = 0;
    if (width == 0 || height == 0) {
        bm_set_error("texture dimensions must be nonzero");
        return BM_ERR_RANGE;
    }
    if (width > 16384 || height > 16384) {
        bm_set_error("texture dimensions exceed 16384");
        return BM_ERR_RANGE;
    }
    if (storage != BM_STORAGE_SHARED && storage != BM_STORAGE_PRIVATE) {
        bm_set_error("unsupported texture storage mode");
        return BM_ERR_RANGE;
    }
    MTLPixelFormat pf;
    if (!bm_pixel_format_from_code(format, &pf)) {
        bm_set_error("unsupported texture format");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        MTLTextureDescriptor *desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:pf
                                                                                       width:(NSUInteger)width
                                                                                      height:(NSUInteger)height
                                                                                   mipmapped:NO];
        desc.storageMode = storage == BM_STORAGE_PRIVATE ? MTLStorageModePrivate : MTLStorageModeShared;
        desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
        id<MTLTexture> tex = [dev newTextureWithDescriptor:desc];
        if (tex == nil) {
            bm_set_error("newTextureWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_texture = bm_keep(tex);
    }
    return BM_OK;
}

int32_t bm_device_new_texture_2d(uint64_t device, uint64_t width, uint64_t height, uint32_t format, uint64_t *out_texture) {
    return bm_device_new_texture_2d_mode(device, width, height, format, BM_STORAGE_SHARED, out_texture);
}

uint64_t bm_texture_width(uint64_t texture) {
    id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
    return t == nil ? 0 : (uint64_t)[t width];
}

uint64_t bm_texture_height(uint64_t texture) {
    id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
    return t == nil ? 0 : (uint64_t)[t height];
}

uint64_t bm_texture_byte_size(uint64_t texture) {
    return bm_texture_bytes_n(texture);
}

uint32_t bm_texture_storage_mode(uint64_t texture) {
    id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
    if (t == nil) return 0xFFFFFFFFu;
    MTLStorageMode sm = [t storageMode];
    if (sm == MTLStorageModePrivate) return BM_STORAGE_PRIVATE;
    if (sm == MTLStorageModeManaged) return BM_STORAGE_MANAGED;
    return BM_STORAGE_SHARED;
}

static uint32_t bm_max_mip_levels(uint64_t width, uint64_t height) {
    uint64_t m = width > height ? width : height;
    uint32_t levels = 1;
    while (m > 1) {
        m >>= 1;
        levels++;
    }
    return levels;
}

static BOOL bm_valid_sample_count(uint32_t sample_count) {
    return sample_count == 1 || sample_count == 2 || sample_count == 4 || sample_count == 8;
}

static uint64_t bm_mip_dim(uint64_t base, uint32_t level) {
    if (level >= 64) return 1;
    uint64_t d = base >> level;
    return d == 0 ? 1 : d;
}

int32_t bm_device_new_texture_2d_ex(
    uint64_t device,
    uint64_t width, uint64_t height,
    uint32_t mip_levels, uint32_t sample_count,
    uint32_t format, uint32_t usage, uint32_t storage,
    uint64_t *out_texture) {
    if (out_texture == NULL) {
        bm_set_error("bm_device_new_texture_2d_ex: null out_texture");
        return BM_ERR_INVALID;
    }
    *out_texture = 0;
    if (width == 0 || height == 0 || width > 4096 || height > 4096) {
        bm_set_error("texture dimensions must be in 1..=4096");
        return BM_ERR_RANGE;
    }
    uint32_t max_mips = bm_max_mip_levels(width, height);
    if (mip_levels == 0 || mip_levels > max_mips) {
        bm_set_error("mip_levels out of range for texture dimensions");
        return BM_ERR_RANGE;
    }
    if (!bm_valid_sample_count(sample_count)) {
        bm_set_error("sample_count must be 1, 2, 4, or 8");
        return BM_ERR_RANGE;
    }
    if (sample_count > 1 && mip_levels != 1) {
        bm_set_error("multisample textures require mip_levels == 1");
        return BM_ERR_RANGE;
    }
    MTLPixelFormat pf;
    if (!bm_pixel_format_from_code(format, &pf)) {
        bm_set_error("unsupported texture format");
        return BM_ERR_RANGE;
    }
    uint32_t all_usage = BM_TEX_USAGE_SHADER_READ | BM_TEX_USAGE_SHADER_WRITE | BM_TEX_USAGE_RENDER_TARGET;
    if (usage == 0 || (usage & ~all_usage) != 0) {
        bm_set_error("invalid texture usage flags");
        return BM_ERR_RANGE;
    }
    if (storage > BM_STORAGE_MANAGED) {
        bm_set_error("unsupported texture storage mode");
        return BM_ERR_RANGE;
    }
    if (sample_count > 1 && storage != BM_STORAGE_PRIVATE) {
        bm_set_error("multisample textures require private storage");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        if (sample_count > 1 && ![dev supportsTextureSampleCount:(NSUInteger)sample_count]) {
            bm_set_error("device does not support requested sample_count");
            return BM_ERR_UNSUPPORTED;
        }
        MTLTextureDescriptor *desc = [[MTLTextureDescriptor alloc] init];
        desc.textureType = sample_count > 1 ? MTLTextureType2DMultisample : MTLTextureType2D;
        desc.pixelFormat = pf;
        desc.width = (NSUInteger)width;
        desc.height = (NSUInteger)height;
        desc.mipmapLevelCount = (NSUInteger)mip_levels;
        desc.sampleCount = (NSUInteger)sample_count;
        MTLTextureUsage mtl_usage = 0;
        if (usage & BM_TEX_USAGE_SHADER_READ) mtl_usage |= MTLTextureUsageShaderRead;
        if (usage & BM_TEX_USAGE_SHADER_WRITE) mtl_usage |= MTLTextureUsageShaderWrite;
        if (usage & BM_TEX_USAGE_RENDER_TARGET) mtl_usage |= MTLTextureUsageRenderTarget;
        desc.usage = mtl_usage;
        if (storage == BM_STORAGE_PRIVATE) {
            desc.storageMode = MTLStorageModePrivate;
        } else if (storage == BM_STORAGE_MANAGED) {
            desc.storageMode = MTLStorageModeManaged;
        } else {
            desc.storageMode = MTLStorageModeShared;
        }
        id<MTLTexture> tex = [dev newTextureWithDescriptor:desc];
        if (tex == nil) {
            bm_set_error("newTextureWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_texture = bm_keep(tex);
    }
    return BM_OK;
}

int32_t bm_device_new_texture_3d(
    uint64_t device,
    uint64_t width, uint64_t height, uint64_t depth,
    uint32_t mip_levels,
    uint32_t format, uint32_t usage, uint32_t storage,
    uint64_t *out_texture) {
    if (out_texture == NULL) {
        bm_set_error("bm_device_new_texture_3d: null out_texture");
        return BM_ERR_INVALID;
    }
    *out_texture = 0;
    if (width == 0 || height == 0 || depth == 0 || width > 512 || height > 512 || depth > 512) {
        bm_set_error("3D texture dimensions must be in 1..=512");
        return BM_ERR_RANGE;
    }
    uint64_t max_side = width > height ? width : height;
    if (depth > max_side) max_side = depth;
    uint32_t max_mips = bm_max_mip_levels(max_side, 1);
    if (mip_levels == 0 || mip_levels > max_mips) {
        bm_set_error("mip_levels out of range for 3D texture dimensions");
        return BM_ERR_RANGE;
    }
    // Metal ends the program for a 3D texture that holds depth.
    if (format == BM_FORMAT_DEPTH32_FLOAT) {
        bm_set_error("a 3D texture cannot hold depth");
        return BM_ERR_RANGE;
    }
    MTLPixelFormat pf;
    if (!bm_pixel_format_from_code(format, &pf)) {
        bm_set_error("unsupported texture format");
        return BM_ERR_RANGE;
    }
    uint32_t all_usage = BM_TEX_USAGE_SHADER_READ | BM_TEX_USAGE_SHADER_WRITE | BM_TEX_USAGE_RENDER_TARGET;
    if (usage == 0 || (usage & ~all_usage) != 0) {
        bm_set_error("invalid texture usage flags");
        return BM_ERR_RANGE;
    }
    if (storage > BM_STORAGE_MANAGED) {
        bm_set_error("unsupported texture storage mode");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        MTLTextureDescriptor *desc = [[MTLTextureDescriptor alloc] init];
        desc.textureType = MTLTextureType3D;
        desc.pixelFormat = pf;
        desc.width = (NSUInteger)width;
        desc.height = (NSUInteger)height;
        desc.depth = (NSUInteger)depth;
        desc.mipmapLevelCount = (NSUInteger)mip_levels;
        MTLTextureUsage mtl_usage = 0;
        if (usage & BM_TEX_USAGE_SHADER_READ) mtl_usage |= MTLTextureUsageShaderRead;
        if (usage & BM_TEX_USAGE_SHADER_WRITE) mtl_usage |= MTLTextureUsageShaderWrite;
        if (usage & BM_TEX_USAGE_RENDER_TARGET) mtl_usage |= MTLTextureUsageRenderTarget;
        desc.usage = mtl_usage;
        if (storage == BM_STORAGE_PRIVATE) {
            desc.storageMode = MTLStorageModePrivate;
        } else if (storage == BM_STORAGE_MANAGED) {
            desc.storageMode = MTLStorageModeManaged;
        } else {
            desc.storageMode = MTLStorageModeShared;
        }
        id<MTLTexture> tex = [dev newTextureWithDescriptor:desc];
        if (tex == nil) {
            bm_set_error("newTextureWithDescriptor (3D) failed");
            return BM_ERR_API;
        }
        *out_texture = bm_keep(tex);
    }
    return BM_OK;
}

int32_t bm_texture_new_view(
    uint64_t texture, uint32_t base_mip, uint32_t mip_count, uint64_t *out_view) {
    if (out_view == NULL) {
        bm_set_error("bm_texture_new_view: null out_view");
        return BM_ERR_INVALID;
    }
    *out_view = 0;
    if (mip_count == 0) {
        bm_set_error("mip_count must be nonzero");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLTexture> tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (tex == nil) {
            bm_set_error("invalid texture handle");
            return BM_ERR_INVALID;
        }
        NSUInteger total = [tex mipmapLevelCount];
        if ((NSUInteger)base_mip >= total || (NSUInteger)mip_count > total - (NSUInteger)base_mip) {
            bm_set_error("texture view mip range out of bounds");
            return BM_ERR_RANGE;
        }
        id<MTLTexture> view = [tex newTextureViewWithPixelFormat:[tex pixelFormat]
                                                     textureType:[tex textureType]
                                                          levels:NSMakeRange((NSUInteger)base_mip, (NSUInteger)mip_count)
                                                          slices:NSMakeRange(0, [tex arrayLength])];
        if (view == nil) {
            bm_set_error("newTextureViewWithPixelFormat failed");
            return BM_ERR_API;
        }
        *out_view = bm_keep(view);
    }
    return BM_OK;
}

uint64_t bm_texture_mip_levels(uint64_t texture) {
    id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
    return t == nil ? 0 : (uint64_t)[t mipmapLevelCount];
}

uint64_t bm_texture_sample_count(uint64_t texture) {
    id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
    return t == nil ? 0 : (uint64_t)[t sampleCount];
}

int32_t bm_texture_replace_region(
    uint64_t texture,
    uint64_t x, uint64_t y, uint64_t width, uint64_t height,
    uint32_t mip_level, uint64_t bytes_per_row,
    const uint8_t *src, size_t len) {
    @autoreleasepool {
        id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (t == nil) {
            bm_set_error("invalid texture handle");
            return BM_ERR_INVALID;
        }
        if ([t storageMode] == MTLStorageModePrivate) {
            bm_set_error("texture storage is private; use a blit encoder for upload");
            return BM_ERR_API;
        }
        if ([t sampleCount] != 1) {
            bm_set_error("cannot upload directly to a multisample texture");
            return BM_ERR_RANGE;
        }
        if (mip_level >= [t mipmapLevelCount]) {
            bm_set_error("mip_level out of range");
            return BM_ERR_RANGE;
        }
        uint64_t mw = bm_mip_dim((uint64_t)[t width], mip_level);
        uint64_t mh = bm_mip_dim((uint64_t)[t height], mip_level);
        if (width == 0 || height == 0 || x > mw || width > mw - x || y > mh || height > mh - y) {
            bm_set_error("texture region out of bounds");
            return BM_ERR_RANGE;
        }
        NSUInteger bpp = bm_bpp_for_pixel_format([t pixelFormat]);
        if (bpp == 0) {
            bm_set_error("texture has unsupported pixel format");
            return BM_ERR_RANGE;
        }
        if (width > UINT64_MAX / (uint64_t)bpp || bytes_per_row < width * (uint64_t)bpp) {
            bm_set_error("bytes_per_row is smaller than width * bytes_per_pixel");
            return BM_ERR_RANGE;
        }
        if (height > UINT64_MAX / bytes_per_row || (uint64_t)len < bytes_per_row * height) {
            bm_set_error("source slice is smaller than bytes_per_row * height");
            return BM_ERR_RANGE;
        }
        if (src == NULL) {
            bm_set_error("bm_texture_replace_region: null source");
            return BM_ERR_INVALID;
        }
        [t replaceRegion:MTLRegionMake2D((NSUInteger)x, (NSUInteger)y, (NSUInteger)width, (NSUInteger)height)
             mipmapLevel:(NSUInteger)mip_level
               withBytes:src
             bytesPerRow:(NSUInteger)bytes_per_row];
    }
    return BM_OK;
}

int32_t bm_texture_replace_bytes(uint64_t texture, const uint8_t *src, size_t len) {
    @autoreleasepool {
        id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (t == nil) {
            bm_set_error("invalid texture handle");
            return BM_ERR_INVALID;
        }
        if ([t storageMode] != MTLStorageModeShared) {
            bm_set_error("texture storage is private; use a blit encoder for upload");
            return BM_ERR_API;
        }
        if (src == NULL && len > 0) {
            bm_set_error("bm_texture_replace_bytes: null source");
            return BM_ERR_INVALID;
        }
        uint64_t need = bm_texture_bytes_n(texture);
        if ((uint64_t)len != need) {
            bm_set_error("texture byte length does not match width*height*format");
            return BM_ERR_RANGE;
        }
        NSUInteger w = [t width];
        NSUInteger h = [t height];
        NSUInteger bpp = bm_bpp_for_pixel_format([t pixelFormat]);
        if (bpp == 0) {
            bm_set_error("texture has unsupported pixel format");
            return BM_ERR_RANGE;
        }
        [t replaceRegion:MTLRegionMake2D(0, 0, w, h) mipmapLevel:0 withBytes:src bytesPerRow:w * bpp];
    }
    return BM_OK;
}

int32_t bm_texture_read_bytes(uint64_t texture, uint8_t *dst, size_t len) {
    @autoreleasepool {
        id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (t == nil) {
            bm_set_error("invalid texture handle");
            return BM_ERR_INVALID;
        }
        if ([t storageMode] == MTLStorageModePrivate) {
            bm_set_error("texture storage is private; use a blit encoder for readback");
            return BM_ERR_API;
        }
        if (dst == NULL && len > 0) {
            bm_set_error("bm_texture_read_bytes: null destination");
            return BM_ERR_INVALID;
        }
        uint64_t need = bm_texture_bytes_n(texture);
        if ((uint64_t)len != need) {
            bm_set_error("texture byte length does not match width*height*format");
            return BM_ERR_RANGE;
        }
        NSUInteger w = [t width];
        NSUInteger h = [t height];
        NSUInteger bpp = bm_bpp_for_pixel_format([t pixelFormat]);
        if (bpp == 0) {
            bm_set_error("texture has unsupported pixel format");
            return BM_ERR_RANGE;
        }
        [t getBytes:dst bytesPerRow:w * bpp fromRegion:MTLRegionMake2D(0, 0, w, h) mipmapLevel:0];
    }
    return BM_OK;
}
int32_t bm_encoder_set_texture(uint64_t encoder, uint64_t index, uint64_t texture) {
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLTexture> tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (enc == nil || tex == nil) {
            bm_set_error("invalid encoder or texture handle");
            return BM_ERR_INVALID;
        }
        if (index >= 32) {
            bm_set_error("texture index must be < 32");
            return BM_ERR_RANGE;
        }
        [enc setTexture:tex atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_device_new_sampler(uint64_t device, uint32_t filter, uint32_t address_mode, uint64_t *out_sampler) {
    if (out_sampler == NULL) {
        bm_set_error("bm_device_new_sampler: null out_sampler");
        return BM_ERR_INVALID;
    }
    *out_sampler = 0;
    MTLSamplerMinMagFilter f;
    switch (filter) {
        case 0: f = MTLSamplerMinMagFilterNearest; break;
        case 1: f = MTLSamplerMinMagFilterLinear; break;
        default:
            bm_set_error("unsupported sampler filter");
            return BM_ERR_RANGE;
    }
    MTLSamplerAddressMode a;
    switch (address_mode) {
        case 0: a = MTLSamplerAddressModeClampToEdge; break;
        case 1: a = MTLSamplerAddressModeRepeat; break;
        case 2: a = MTLSamplerAddressModeMirrorRepeat; break;
        default:
            bm_set_error("unsupported sampler address mode");
            return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        MTLSamplerDescriptor *desc = [[MTLSamplerDescriptor alloc] init];
        desc.minFilter = f;
        desc.magFilter = f;
        desc.sAddressMode = a;
        desc.tAddressMode = a;
        desc.rAddressMode = a;
        id<MTLSamplerState> s = [dev newSamplerStateWithDescriptor:desc];
        if (s == nil) {
            bm_set_error("newSamplerStateWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_sampler = bm_keep(s);
    }
    return BM_OK;
}

int32_t bm_encoder_set_sampler(uint64_t encoder, uint64_t index, uint64_t sampler) {
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLSamplerState> s = (__bridge id<MTLSamplerState>)(void *)(uintptr_t)sampler;
        if (enc == nil || s == nil) {
            bm_set_error("invalid encoder or sampler handle");
            return BM_ERR_INVALID;
        }
        if (index >= 16) {
            bm_set_error("sampler index must be < 16");
            return BM_ERR_RANGE;
        }
        [enc setSamplerState:s atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_device_new_event(uint64_t device, uint64_t *out_event) {
    if (out_event == NULL) {
        bm_set_error("bm_device_new_event: null out_event");
        return BM_ERR_INVALID;
    }
    *out_event = 0;
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        id<MTLEvent> ev = [dev newEvent];
        if (ev == nil) {
            bm_set_error("newEvent failed");
            return BM_ERR_API;
        }
        *out_event = bm_keep(ev);
    }
    return BM_OK;
}

int32_t bm_device_new_shared_event(uint64_t device, uint64_t *out_event) {
    if (out_event == NULL) {
        bm_set_error("bm_device_new_shared_event: null out_event");
        return BM_ERR_INVALID;
    }
    *out_event = 0;
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        id<MTLSharedEvent> ev = [dev newSharedEvent];
        if (ev == nil) {
            bm_set_error("newSharedEvent failed");
            return BM_ERR_API;
        }
        *out_event = bm_keep(ev);
    }
    return BM_OK;
}

uint64_t bm_shared_event_signaled_value(uint64_t event) {
    id<MTLSharedEvent> ev = (__bridge id<MTLSharedEvent>)(void *)(uintptr_t)event;
    return ev == nil ? 0 : (uint64_t)[ev signaledValue];
}

void bm_shared_event_set_signaled_value(uint64_t event, uint64_t value) {
    id<MTLSharedEvent> ev = (__bridge id<MTLSharedEvent>)(void *)(uintptr_t)event;
    if (ev != nil) [ev setSignaledValue:value];
}

int32_t bm_shared_event_wait_until(uint64_t event, uint64_t value, uint64_t timeout_ms) {
    id<MTLSharedEvent> ev = (__bridge id<MTLSharedEvent>)(void *)(uintptr_t)event;
    if (ev == nil) {
        bm_set_error("invalid event handle");
        return BM_ERR_INVALID;
    }
    BOOL ok = [ev waitUntilSignaledValue:value timeoutMS:timeout_ms];
    if (!ok) {
        bm_set_error("timed out waiting for shared event");
        return BM_ERR_COMMAND;
    }
    return BM_OK;
}

int32_t bm_cb_encode_signal_event(uint64_t cb, uint64_t event, uint64_t value) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        id<MTLEvent> ev = (__bridge id<MTLEvent>)(void *)(uintptr_t)event;
        if (cmd == nil || ev == nil) {
            bm_set_error("invalid command buffer or event handle");
            return BM_ERR_INVALID;
        }
        [cmd encodeSignalEvent:ev value:value];
    }
    return BM_OK;
}

int32_t bm_cb_encode_wait_event(uint64_t cb, uint64_t event, uint64_t value) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        id<MTLEvent> ev = (__bridge id<MTLEvent>)(void *)(uintptr_t)event;
        if (cmd == nil || ev == nil) {
            bm_set_error("invalid command buffer or event handle");
            return BM_ERR_INVALID;
        }
        [cmd encodeWaitForEvent:ev value:value];
    }
    return BM_OK;
}

static MTLResourceUsage bm_resource_usage(uint32_t usage) {
    MTLResourceUsage result = 0;
    if (usage & BM_USAGE_READ) result |= MTLResourceUsageRead;
    if (usage & BM_USAGE_WRITE) result |= MTLResourceUsageWrite;
    if (usage & BM_USAGE_SAMPLE) result |= MTLResourceUsageSample;
    return result;
}

int32_t bm_encoder_dispatch_threads(
    uint64_t encoder,
    uint64_t gx, uint64_t gy, uint64_t gz,
    uint64_t tx, uint64_t ty, uint64_t tz) {
    if (gx == 0 || gy == 0 || gz == 0 || tx == 0 || ty == 0 || tz == 0) {
        bm_set_error("threadgroup and grid dimensions must be nonzero");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        MTLSize threads = { (NSUInteger)gx, (NSUInteger)gy, (NSUInteger)gz };
        MTLSize group = { (NSUInteger)tx, (NSUInteger)ty, (NSUInteger)tz };
        [enc dispatchThreads:threads threadsPerThreadgroup:group];
    }
    return BM_OK;
}

int32_t bm_encoder_set_threadgroup_memory_length(uint64_t encoder, uint64_t index, uint64_t length) {
    if (length == 0) {
        bm_set_error("threadgroup memory length must be nonzero");
        return BM_ERR_RANGE;
    }
    if (index >= 32) {
        bm_set_error("threadgroup memory index must be < 32");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        [enc setThreadgroupMemoryLength:(NSUInteger)length atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_encoder_use_buffer(uint64_t encoder, uint64_t buffer, uint32_t usage) {
    if (usage == 0 || (usage & ~(uint32_t)(BM_USAGE_READ | BM_USAGE_WRITE | BM_USAGE_SAMPLE)) != 0) {
        bm_set_error("invalid resource usage flags");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid encoder or buffer handle");
            return BM_ERR_INVALID;
        }
        [enc useResource:buf usage:bm_resource_usage(usage)];
    }
    return BM_OK;
}

int32_t bm_encoder_use_texture(uint64_t encoder, uint64_t texture, uint32_t usage) {
    if (usage == 0 || (usage & ~(uint32_t)(BM_USAGE_READ | BM_USAGE_WRITE | BM_USAGE_SAMPLE)) != 0) {
        bm_set_error("invalid resource usage flags");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLTexture> tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (enc == nil || tex == nil) {
            bm_set_error("invalid encoder or texture handle");
            return BM_ERR_INVALID;
        }
        [enc useResource:tex usage:bm_resource_usage(usage)];
    }
    return BM_OK;
}

int32_t bm_encoder_use_heap(uint64_t encoder, uint64_t heap) {
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLHeap> h = (__bridge id<MTLHeap>)(void *)(uintptr_t)heap;
        if (enc == nil || h == nil) {
            bm_set_error("invalid encoder or heap handle");
            return BM_ERR_INVALID;
        }
        [enc useHeap:h];
    }
    return BM_OK;
}

// --- Blit encoder ---------------------------------------------------------------------------

int32_t bm_blit_fill_buffer(uint64_t blit, uint64_t buffer, uint64_t offset, uint64_t length, uint8_t value) {
    @autoreleasepool {
        id<MTLBlitCommandEncoder> enc = (__bridge id<MTLBlitCommandEncoder>)(void *)(uintptr_t)blit;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid blit encoder or buffer handle");
            return BM_ERR_INVALID;
        }
        uint64_t total = (uint64_t)[buf length];
        if (offset > total || length > total - offset) {
            bm_set_error("blit fill range out of bounds");
            return BM_ERR_RANGE;
        }
        if (length > 0) [enc fillBuffer:buf range:NSMakeRange((NSUInteger)offset, (NSUInteger)length) value:value];
    }
    return BM_OK;
}

int32_t bm_blit_copy_buffer(
    uint64_t blit, uint64_t src, uint64_t src_offset, uint64_t dst, uint64_t dst_offset, uint64_t length) {
    @autoreleasepool {
        id<MTLBlitCommandEncoder> enc = (__bridge id<MTLBlitCommandEncoder>)(void *)(uintptr_t)blit;
        id<MTLBuffer> s = (__bridge id<MTLBuffer>)(void *)(uintptr_t)src;
        id<MTLBuffer> d = (__bridge id<MTLBuffer>)(void *)(uintptr_t)dst;
        if (enc == nil || s == nil || d == nil) {
            bm_set_error("invalid blit encoder or buffer handle");
            return BM_ERR_INVALID;
        }
        uint64_t slen = (uint64_t)[s length];
        uint64_t dlen = (uint64_t)[d length];
        if (src_offset > slen || length > slen - src_offset || dst_offset > dlen || length > dlen - dst_offset) {
            bm_set_error("blit copy range out of bounds");
            return BM_ERR_RANGE;
        }
        if (length > 0) {
            [enc copyFromBuffer:s
                   sourceOffset:(NSUInteger)src_offset
                       toBuffer:d
              destinationOffset:(NSUInteger)dst_offset
                           size:(NSUInteger)length];
        }
    }
    return BM_OK;
}

int32_t bm_blit_copy_buffer_to_texture(
    uint64_t blit, uint64_t buffer, uint64_t buffer_offset, uint64_t bytes_per_row, uint64_t bytes_per_image,
    uint64_t texture, uint64_t width, uint64_t height) {
    @autoreleasepool {
        id<MTLBlitCommandEncoder> enc = (__bridge id<MTLBlitCommandEncoder>)(void *)(uintptr_t)blit;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        id<MTLTexture> tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (enc == nil || buf == nil || tex == nil) {
            bm_set_error("invalid blit encoder, buffer or texture handle");
            return BM_ERR_INVALID;
        }
        if (width == 0 || height == 0 || width > (uint64_t)[tex width] || height > (uint64_t)[tex height]) {
            bm_set_error("blit texture region out of bounds");
            return BM_ERR_RANGE;
        }
        NSUInteger bpp = bm_bpp_for_pixel_format([tex pixelFormat]);
        if (bpp == 0) {
            bm_set_error("texture has unsupported pixel format");
            return BM_ERR_RANGE;
        }
        uint64_t min_row = width * (uint64_t)bpp;
        if (bytes_per_row < min_row) {
            bm_set_error("bytes_per_row is smaller than width * bytes_per_pixel");
            return BM_ERR_RANGE;
        }
        uint64_t image_bytes = bytes_per_image == 0 ? bytes_per_row * height : bytes_per_image;
        if (image_bytes < bytes_per_row * height) {
            bm_set_error("bytes_per_image is smaller than bytes_per_row * height");
            return BM_ERR_RANGE;
        }
        uint64_t total = (uint64_t)[buf length];
        if (buffer_offset > total || image_bytes > total - buffer_offset) {
            bm_set_error("blit source buffer range out of bounds");
            return BM_ERR_RANGE;
        }
        [enc copyFromBuffer:buf
                   sourceOffset:(NSUInteger)buffer_offset
              sourceBytesPerRow:(NSUInteger)bytes_per_row
            sourceBytesPerImage:(NSUInteger)image_bytes
                     sourceSize:MTLSizeMake((NSUInteger)width, (NSUInteger)height, 1)
                      toTexture:tex
               destinationSlice:0
               destinationLevel:0
              destinationOrigin:MTLOriginMake(0, 0, 0)];
    }
    return BM_OK;
}

int32_t bm_blit_copy_texture_to_buffer(
    uint64_t blit, uint64_t texture, uint64_t buffer, uint64_t buffer_offset, uint64_t bytes_per_row,
    uint64_t bytes_per_image, uint64_t width, uint64_t height) {
    @autoreleasepool {
        id<MTLBlitCommandEncoder> enc = (__bridge id<MTLBlitCommandEncoder>)(void *)(uintptr_t)blit;
        id<MTLTexture> tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (enc == nil || buf == nil || tex == nil) {
            bm_set_error("invalid blit encoder, buffer or texture handle");
            return BM_ERR_INVALID;
        }
        if (width == 0 || height == 0 || width > (uint64_t)[tex width] || height > (uint64_t)[tex height]) {
            bm_set_error("blit texture region out of bounds");
            return BM_ERR_RANGE;
        }
        NSUInteger bpp = bm_bpp_for_pixel_format([tex pixelFormat]);
        if (bpp == 0) {
            bm_set_error("texture has unsupported pixel format");
            return BM_ERR_RANGE;
        }
        uint64_t min_row = width * (uint64_t)bpp;
        if (bytes_per_row < min_row) {
            bm_set_error("bytes_per_row is smaller than width * bytes_per_pixel");
            return BM_ERR_RANGE;
        }
        uint64_t image_bytes = bytes_per_image == 0 ? bytes_per_row * height : bytes_per_image;
        if (image_bytes < bytes_per_row * height) {
            bm_set_error("bytes_per_image is smaller than bytes_per_row * height");
            return BM_ERR_RANGE;
        }
        uint64_t total = (uint64_t)[buf length];
        if (buffer_offset > total || image_bytes > total - buffer_offset) {
            bm_set_error("blit destination buffer range out of bounds");
            return BM_ERR_RANGE;
        }
        [enc copyFromTexture:tex
                  sourceSlice:0
                  sourceLevel:0
                 sourceOrigin:MTLOriginMake(0, 0, 0)
                   sourceSize:MTLSizeMake((NSUInteger)width, (NSUInteger)height, 1)
                     toBuffer:buf
            destinationOffset:(NSUInteger)buffer_offset
       destinationBytesPerRow:(NSUInteger)bytes_per_row
     destinationBytesPerImage:(NSUInteger)image_bytes];
    }
    return BM_OK;
}

int32_t bm_blit_generate_mipmaps(uint64_t blit, uint64_t texture) {
    @autoreleasepool {
        id<MTLBlitCommandEncoder> enc = (__bridge id<MTLBlitCommandEncoder>)(void *)(uintptr_t)blit;
        id<MTLTexture> tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (enc == nil || tex == nil) {
            bm_set_error("invalid blit encoder or texture handle");
            return BM_ERR_INVALID;
        }
        if ([tex sampleCount] != 1) {
            bm_set_error("cannot generate mipmaps for multisample texture");
            return BM_ERR_RANGE;
        }
        if ([tex mipmapLevelCount] <= 1) {
            bm_set_error("texture has no mip levels to generate");
            return BM_ERR_RANGE;
        }
        if (bm_is_depth_format([tex pixelFormat])) {
            bm_set_error("cannot generate mipmaps for depth texture");
            return BM_ERR_RANGE;
        }
        [enc generateMipmapsForTexture:tex];
    }
    return BM_OK;
}

int32_t bm_blit_copy_texture(
    uint64_t blit,
    uint64_t src, uint32_t src_level, uint64_t src_x, uint64_t src_y,
    uint64_t dst, uint32_t dst_level, uint64_t dst_x, uint64_t dst_y,
    uint64_t width, uint64_t height) {
    @autoreleasepool {
        id<MTLBlitCommandEncoder> enc = (__bridge id<MTLBlitCommandEncoder>)(void *)(uintptr_t)blit;
        id<MTLTexture> st = (__bridge id<MTLTexture>)(void *)(uintptr_t)src;
        id<MTLTexture> dt = (__bridge id<MTLTexture>)(void *)(uintptr_t)dst;
        if (enc == nil || st == nil || dt == nil) {
            bm_set_error("invalid blit encoder or texture handle");
            return BM_ERR_INVALID;
        }
        if ([st pixelFormat] != [dt pixelFormat]) {
            bm_set_error("copy_texture pixel formats must match");
            return BM_ERR_RANGE;
        }
        if ([st sampleCount] != [dt sampleCount]) {
            bm_set_error("copy_texture sample counts must match");
            return BM_ERR_RANGE;
        }
        if (src_level >= [st mipmapLevelCount] || dst_level >= [dt mipmapLevelCount]) {
            bm_set_error("copy_texture mip level out of range");
            return BM_ERR_RANGE;
        }
        uint64_t sw = bm_mip_dim((uint64_t)[st width], src_level);
        uint64_t sh = bm_mip_dim((uint64_t)[st height], src_level);
        uint64_t dw = bm_mip_dim((uint64_t)[dt width], dst_level);
        uint64_t dh = bm_mip_dim((uint64_t)[dt height], dst_level);
        if (width == 0 || height == 0 ||
            src_x > sw || width > sw - src_x || src_y > sh || height > sh - src_y ||
            dst_x > dw || width > dw - dst_x || dst_y > dh || height > dh - dst_y) {
            bm_set_error("copy_texture region out of bounds");
            return BM_ERR_RANGE;
        }
        [enc copyFromTexture:st
                 sourceSlice:0
                 sourceLevel:(NSUInteger)src_level
                sourceOrigin:MTLOriginMake((NSUInteger)src_x, (NSUInteger)src_y, 0)
                  sourceSize:MTLSizeMake((NSUInteger)width, (NSUInteger)height, 1)
                   toTexture:dt
            destinationSlice:0
            destinationLevel:(NSUInteger)dst_level
           destinationOrigin:MTLOriginMake((NSUInteger)dst_x, (NSUInteger)dst_y, 0)];
    }
    return BM_OK;
}

int32_t bm_blit_end(uint64_t blit) {
    @autoreleasepool {
        id<MTLBlitCommandEncoder> enc = (__bridge id<MTLBlitCommandEncoder>)(void *)(uintptr_t)blit;
        if (enc == nil) {
            bm_set_error("invalid blit encoder handle");
            return BM_ERR_INVALID;
        }
        [enc endEncoding];
    }
    return BM_OK;
}

// --- Argument encoders ----------------------------------------------------------------------

static MTLBindingAccess bm_binding_access(uint32_t access) {
    switch (access) {
        case 0: return MTLBindingAccessReadOnly;
        case 1: return MTLBindingAccessReadWrite;
        case 2: return MTLBindingAccessWriteOnly;
        default: return (MTLBindingAccess)999;
    }
}

int32_t bm_device_new_argument_encoder(
    uint64_t device, const uint8_t *entries, size_t entries_bytes, uint64_t *out_encoder) {
    if (out_encoder == NULL) {
        bm_set_error("bm_device_new_argument_encoder: null out_encoder");
        return BM_ERR_INVALID;
    }
    *out_encoder = 0;
    if (entries == NULL || entries_bytes < 20 || entries_bytes % 20 != 0) {
        bm_set_error("argument encoder requires at least one 20-byte descriptor entry");
        return BM_ERR_RANGE;
    }
    size_t entry_count = entries_bytes / 20;
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        if ([dev argumentBuffersSupport] != MTLArgumentBuffersTier2) {
            bm_set_error("argument buffer tier 2 is required");
            return BM_ERR_UNSUPPORTED;
        }
        NSMutableArray<MTLArgumentDescriptor *> *array = [NSMutableArray arrayWithCapacity:entry_count];
        const uint8_t *raw = (const uint8_t *)entries;
        for (size_t i = 0; i < entry_count; i++) {
            uint32_t v[5];
            memcpy(v, raw + i * 20, sizeof(v));
            uint32_t kind = v[0], access = v[1], index = v[2], array_length = v[3], texture_type = v[4];
            MTLBindingAccess acc = bm_binding_access(access);
            if (acc == (MTLBindingAccess)999) {
                bm_set_error("invalid argument access kind");
                return BM_ERR_RANGE;
            }
            MTLArgumentDescriptor *d = [MTLArgumentDescriptor argumentDescriptor];
            switch (kind) {
                case 0: d.dataType = MTLDataTypePointer; break;
                case 1:
                    d.dataType = MTLDataTypeTexture;
                    d.textureType = texture_type == 0 ? MTLTextureType2D : (MTLTextureType)texture_type;
                    break;
                case 2: d.dataType = MTLDataTypeSampler; break;
                default:
                    bm_set_error("invalid argument kind");
                    return BM_ERR_RANGE;
            }
            d.access = acc;
            d.index = (NSUInteger)index;
            d.arrayLength = (NSUInteger)array_length;
            [array addObject:d];
        }
        id<MTLArgumentEncoder> encoder = [dev newArgumentEncoderWithArguments:array];
        if (encoder == nil) {
            bm_set_error("newArgumentEncoderWithArguments failed");
            return BM_ERR_API;
        }
        *out_encoder = bm_keep(encoder);
    }
    return BM_OK;
}

uint64_t bm_argument_encoder_encoded_length(uint64_t encoder) {
    id<MTLArgumentEncoder> enc = (__bridge id<MTLArgumentEncoder>)(void *)(uintptr_t)encoder;
    return enc == nil ? 0 : (uint64_t)[enc encodedLength];
}

uint64_t bm_argument_encoder_alignment(uint64_t encoder) {
    id<MTLArgumentEncoder> enc = (__bridge id<MTLArgumentEncoder>)(void *)(uintptr_t)encoder;
    return enc == nil ? 0 : (uint64_t)[enc alignment];
}

int32_t bm_argument_encoder_set_argument_buffer(uint64_t encoder, uint64_t buffer, uint64_t offset) {
    @autoreleasepool {
        id<MTLArgumentEncoder> enc = (__bridge id<MTLArgumentEncoder>)(void *)(uintptr_t)encoder;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid argument encoder or buffer handle");
            return BM_ERR_INVALID;
        }
        if (buf.storageMode == MTLStorageModePrivate) {
            bm_set_error("argument encoder cannot write private storage");
            return BM_ERR_API;
        }
        if (offset > buf.length || enc.encodedLength > buf.length - offset) {
            bm_set_error("argument buffer offset out of range");
            return BM_ERR_RANGE;
        }
        if (enc.alignment && offset % enc.alignment) {
            bm_set_error("argument buffer offset is misaligned");
            return BM_ERR_RANGE;
        }
        [enc setArgumentBuffer:buf offset:(NSUInteger)offset];
    }
    return BM_OK;
}

int32_t bm_argument_encoder_set_buffer(uint64_t encoder, uint64_t index, uint64_t buffer, uint64_t offset) {
    @autoreleasepool {
        id<MTLArgumentEncoder> enc = (__bridge id<MTLArgumentEncoder>)(void *)(uintptr_t)encoder;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid argument encoder or buffer handle");
            return BM_ERR_INVALID;
        }
        if (offset > (uint64_t)[buf length]) {
            bm_set_error("argument buffer offset out of range");
            return BM_ERR_RANGE;
        }
        [enc setBuffer:buf offset:(NSUInteger)offset atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_argument_encoder_set_texture(uint64_t encoder, uint64_t index, uint64_t texture) {
    @autoreleasepool {
        id<MTLArgumentEncoder> enc = (__bridge id<MTLArgumentEncoder>)(void *)(uintptr_t)encoder;
        id<MTLTexture> tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (enc == nil || tex == nil) {
            bm_set_error("invalid argument encoder or texture handle");
            return BM_ERR_INVALID;
        }
        [enc setTexture:tex atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_argument_encoder_set_sampler(uint64_t encoder, uint64_t index, uint64_t sampler) {
    @autoreleasepool {
        id<MTLArgumentEncoder> enc = (__bridge id<MTLArgumentEncoder>)(void *)(uintptr_t)encoder;
        id<MTLSamplerState> s = (__bridge id<MTLSamplerState>)(void *)(uintptr_t)sampler;
        if (enc == nil || s == nil) {
            bm_set_error("invalid argument encoder or sampler handle");
            return BM_ERR_INVALID;
        }
        [enc setSamplerState:s atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_encoder_set_argument_buffer(uint64_t encoder, uint64_t buffer, uint64_t offset, uint64_t index) {
    @autoreleasepool {
        id<MTLComputeCommandEncoder> enc = (__bridge id<MTLComputeCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid encoder or argument buffer handle");
            return BM_ERR_INVALID;
        }
        if (index >= 31) {
            bm_set_error("buffer index must be < 31");
            return BM_ERR_RANGE;
        }
        if (offset > (uint64_t)[buf length]) {
            bm_set_error("argument buffer offset out of range");
            return BM_ERR_RANGE;
        }
        // Compute argument buffers are bound as regular buffers at their [[buffer(n)]] index.
        [enc setBuffer:buf offset:(NSUInteger)offset atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

// --- Residency sets -------------------------------------------------------------------------

int32_t bm_device_new_residency_set(uint64_t device, uint64_t *out_set) {
    if (out_set == NULL) {
        bm_set_error("bm_device_new_residency_set: null out_set");
        return BM_ERR_INVALID;
    }
    *out_set = 0;
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        if (![dev respondsToSelector:@selector(newResidencySetWithDescriptor:error:)]) {
            bm_set_error("residency sets are unavailable on this device");
            return BM_ERR_UNSUPPORTED;
        }
        MTLResidencySetDescriptor *desc = [[MTLResidencySetDescriptor alloc] init];
        NSError *err = nil;
        id<MTLResidencySet> set = [dev newResidencySetWithDescriptor:desc error:&err];
        if (set == nil) {
            bm_set_nserror(err, "newResidencySetWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_set = bm_keep(set);
    }
    return BM_OK;
}

int32_t bm_residency_set_add_buffer(uint64_t set, uint64_t buffer) {
    @autoreleasepool {
        id<MTLResidencySet> s = (__bridge id<MTLResidencySet>)(void *)(uintptr_t)set;
        id<MTLBuffer> b = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (s == nil || b == nil) {
            bm_set_error("invalid residency set or buffer handle");
            return BM_ERR_INVALID;
        }
        [s addAllocation:b];
    }
    return BM_OK;
}

int32_t bm_residency_set_commit(uint64_t set) {
    id<MTLResidencySet> s = (__bridge id<MTLResidencySet>)(void *)(uintptr_t)set;
    if (s == nil) {
        bm_set_error("invalid residency set handle");
        return BM_ERR_INVALID;
    }
    [s commit];
    return BM_OK;
}

int32_t bm_residency_set_request(uint64_t set) {
    id<MTLResidencySet> s = (__bridge id<MTLResidencySet>)(void *)(uintptr_t)set;
    if (s == nil) {
        bm_set_error("invalid residency set handle");
        return BM_ERR_INVALID;
    }
    [s requestResidency];
    return BM_OK;
}

int32_t bm_residency_set_end(uint64_t set) {
    id<MTLResidencySet> s = (__bridge id<MTLResidencySet>)(void *)(uintptr_t)set;
    if (s == nil) {
        bm_set_error("invalid residency set handle");
        return BM_ERR_INVALID;
    }
    [s endResidency];
    return BM_OK;
}

uint64_t bm_residency_set_allocation_count(uint64_t set) {
    id<MTLResidencySet> s = (__bridge id<MTLResidencySet>)(void *)(uintptr_t)set;
    return s == nil ? 0 : (uint64_t)[s allocationCount];
}

int32_t bm_queue_add_residency_set(uint64_t queue, uint64_t set) {
    @autoreleasepool {
        id<MTLCommandQueue> q = (__bridge id<MTLCommandQueue>)(void *)(uintptr_t)queue;
        id<MTLResidencySet> s = (__bridge id<MTLResidencySet>)(void *)(uintptr_t)set;
        if (q == nil || s == nil) {
            bm_set_error("invalid queue or residency set handle");
            return BM_ERR_INVALID;
        }
        if (![q respondsToSelector:@selector(addResidencySet:)]) {
            bm_set_error("queue residency sets unavailable");
            return BM_ERR_UNSUPPORTED;
        }
        [q addResidencySet:s];
    }
    return BM_OK;
}

int32_t bm_queue_remove_residency_set(uint64_t queue, uint64_t set) {
    @autoreleasepool {
        id<MTLCommandQueue> q = (__bridge id<MTLCommandQueue>)(void *)(uintptr_t)queue;
        id<MTLResidencySet> s = (__bridge id<MTLResidencySet>)(void *)(uintptr_t)set;
        if (q == nil || s == nil) {
            bm_set_error("invalid queue or residency set handle");
            return BM_ERR_INVALID;
        }
        if (![q respondsToSelector:@selector(removeResidencySet:)]) {
            bm_set_error("queue residency sets unavailable");
            return BM_ERR_UNSUPPORTED;
        }
        [q removeResidencySet:s];
    }
    return BM_OK;
}

// --- Async completion / scheduling ----------------------------------------------------------

int32_t bm_cb_wait_until_scheduled(uint64_t cb) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        [cmd waitUntilScheduled];
    }
    return BM_OK;
}

// Legacy C ABI: the caller owns the backing memory until completion.
int32_t bm_cb_add_completed_counter(uint64_t cb, uint64_t counter_addr) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        if (counter_addr == 0 || counter_addr % _Alignof(uint64_t)) {
            bm_set_error("completion counter address is null or misaligned");
            return BM_ERR_INVALID;
        }
        uint64_t *counter = (uint64_t *)(uintptr_t)counter_addr;
        [cmd addCompletedHandler:^(id<MTLCommandBuffer> buffer) {
            (void)buffer;
            __atomic_fetch_add(counter, 1, __ATOMIC_SEQ_CST);
        }];
    }
    return BM_OK;
}

int32_t bm_cb_add_completed_buffer(uint64_t cb, uint64_t buffer) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (!cmd) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        id<MTLBuffer> buf = nil;
        int32_t rc = bm_buffer_check(buffer, 0, sizeof(uint64_t), &buf);
        if (rc != BM_OK) return rc;
        // Capture the buffer strongly, including for unretained command buffers.
        [cmd addCompletedHandler:^(id<MTLCommandBuffer> unused) {
            (void)unused;
            __atomic_fetch_add((uint64_t *)buf.contents, 1, __ATOMIC_SEQ_CST);
        }];
    }
    return BM_OK;
}

int32_t bm_buffer_counter_value(uint64_t buffer, uint64_t *out_value) {
    if (!out_value) {
        bm_set_error("bm_buffer_counter_value: null out_value");
        return BM_ERR_INVALID;
    }
    *out_value = 0;
    @autoreleasepool {
        id<MTLBuffer> buf = nil;
        int32_t rc = bm_buffer_check(buffer, 0, sizeof(uint64_t), &buf);
        if (rc != BM_OK) return rc;
        *out_value = __atomic_load_n((uint64_t *)buf.contents, __ATOMIC_SEQ_CST);
    }
    return BM_OK;
}

static NSString *bm_nsstring(const uint8_t *bytes, size_t len) {
    if (bytes == NULL) return nil;
    return [[NSString alloc] initWithBytes:bytes length:len encoding:NSUTF8StringEncoding];
}

int32_t bm_queue_set_label(uint64_t queue, const uint8_t *label, size_t len) {
    @autoreleasepool {
        id<MTLCommandQueue> q = (__bridge id<MTLCommandQueue>)(void *)(uintptr_t)queue;
        if (q == nil) {
            bm_set_error("invalid queue handle");
            return BM_ERR_INVALID;
        }
        NSString *s = bm_nsstring(label, len);
        if (s == nil) {
            bm_set_error("label is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        q.label = s;
    }
    return BM_OK;
}

int32_t bm_cb_set_label(uint64_t cb, const uint8_t *label, size_t len) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        NSString *s = bm_nsstring(label, len);
        if (s == nil) {
            bm_set_error("label is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        cmd.label = s;
    }
    return BM_OK;
}

int32_t bm_encoder_set_label(uint64_t encoder, const uint8_t *label, size_t len) {
    @autoreleasepool {
        id<MTLCommandEncoder> enc = (__bridge id<MTLCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        NSString *s = bm_nsstring(label, len);
        if (s == nil) {
            bm_set_error("label is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        enc.label = s;
    }
    return BM_OK;
}

int32_t bm_encoder_insert_debug_signpost(uint64_t encoder, const uint8_t *label, size_t len) {
    @autoreleasepool {
        id<MTLCommandEncoder> enc = (__bridge id<MTLCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        NSString *s = bm_nsstring(label, len);
        if (s == nil) {
            bm_set_error("signpost label is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        [enc insertDebugSignpost:s];
    }
    return BM_OK;
}

int32_t bm_encoder_push_debug_group(uint64_t encoder, const uint8_t *label, size_t len) {
    @autoreleasepool {
        id<MTLCommandEncoder> enc = (__bridge id<MTLCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        NSString *s = bm_nsstring(label, len);
        if (s == nil) {
            bm_set_error("debug group label is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        [enc pushDebugGroup:s];
    }
    return BM_OK;
}

int32_t bm_encoder_pop_debug_group(uint64_t encoder) {
    @autoreleasepool {
        id<MTLCommandEncoder> enc = (__bridge id<MTLCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid encoder handle");
            return BM_ERR_INVALID;
        }
        [enc popDebugGroup];
    }
    return BM_OK;
}

int32_t bm_cb_push_debug_group(uint64_t cb, const uint8_t *label, size_t len) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        NSString *s = bm_nsstring(label, len);
        if (s == nil) {
            bm_set_error("debug group label is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        [cmd pushDebugGroup:s];
    }
    return BM_OK;
}

int32_t bm_cb_pop_debug_group(uint64_t cb) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        [cmd popDebugGroup];
    }
    return BM_OK;
}

uint64_t bm_cb_kernel_time_ns(uint64_t cb) {
    id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
    if (cmd == nil) return 0;
    CFTimeInterval start = [cmd kernelStartTime];
    CFTimeInterval end = [cmd kernelEndTime];
    if (start <= 0.0 || end <= start) return 0;
    return (uint64_t)((end - start) * 1.0e9);
}

// --- Extended samplers, depth/stencil, render pipelines, render encoder, CAMetalLayer ------

static BOOL bm_min_mag_filter(uint32_t code, MTLSamplerMinMagFilter *out) {
    switch (code) {
        case 0: *out = MTLSamplerMinMagFilterNearest; return YES;
        case 1: *out = MTLSamplerMinMagFilterLinear; return YES;
        default: return NO;
    }
}

static BOOL bm_mip_filter_from_code(uint32_t code, MTLSamplerMipFilter *out) {
    switch (code) {
        case BM_MIP_FILTER_NEAREST: *out = MTLSamplerMipFilterNearest; return YES;
        case BM_MIP_FILTER_LINEAR: *out = MTLSamplerMipFilterLinear; return YES;
        case BM_MIP_FILTER_NONE: *out = MTLSamplerMipFilterNotMipmapped; return YES;
        default: return NO;
    }
}

static BOOL bm_address_mode_from_code(uint32_t code, MTLSamplerAddressMode *out) {
    switch (code) {
        case 0: *out = MTLSamplerAddressModeClampToEdge; return YES;
        case 1: *out = MTLSamplerAddressModeRepeat; return YES;
        case 2: *out = MTLSamplerAddressModeMirrorRepeat; return YES;
        default: return NO;
    }
}

int32_t bm_device_new_sampler_ex(
    uint64_t device,
    uint32_t min_filter, uint32_t mag_filter, uint32_t mip_filter,
    uint32_t address_s, uint32_t address_t,
    uint32_t max_anisotropy,
    uint64_t *out_sampler) {
    if (out_sampler == NULL) {
        bm_set_error("bm_device_new_sampler_ex: null out_sampler");
        return BM_ERR_INVALID;
    }
    *out_sampler = 0;
    MTLSamplerMinMagFilter min_f, mag_f;
    MTLSamplerMipFilter mip_f;
    MTLSamplerAddressMode addr_s, addr_t;
    if (!bm_min_mag_filter(min_filter, &min_f) || !bm_min_mag_filter(mag_filter, &mag_f)) {
        bm_set_error("unsupported sampler min/mag filter");
        return BM_ERR_RANGE;
    }
    if (!bm_mip_filter_from_code(mip_filter, &mip_f)) {
        bm_set_error("unsupported sampler mip filter");
        return BM_ERR_RANGE;
    }
    if (!bm_address_mode_from_code(address_s, &addr_s) || !bm_address_mode_from_code(address_t, &addr_t)) {
        bm_set_error("unsupported sampler address mode");
        return BM_ERR_RANGE;
    }
    if (max_anisotropy < 1 || max_anisotropy > 16) {
        bm_set_error("max_anisotropy must be in 1..=16");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        MTLSamplerDescriptor *desc = [[MTLSamplerDescriptor alloc] init];
        desc.minFilter = min_f;
        desc.magFilter = mag_f;
        desc.mipFilter = mip_f;
        desc.sAddressMode = addr_s;
        desc.tAddressMode = addr_t;
        desc.rAddressMode = MTLSamplerAddressModeClampToEdge;
        desc.maxAnisotropy = (NSUInteger)max_anisotropy;
        id<MTLSamplerState> s = [dev newSamplerStateWithDescriptor:desc];
        if (s == nil) {
            bm_set_error("newSamplerStateWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_sampler = bm_keep(s);
    }
    return BM_OK;
}

int32_t bm_device_new_sampler_3d(
    uint64_t device,
    uint32_t min_filter, uint32_t mag_filter, uint32_t mip_filter,
    uint32_t address_s, uint32_t address_t, uint32_t address_r,
    uint32_t max_anisotropy,
    uint64_t *out_sampler) {
    if (out_sampler == NULL) {
        bm_set_error("bm_device_new_sampler_3d: null out_sampler");
        return BM_ERR_INVALID;
    }
    *out_sampler = 0;
    MTLSamplerMinMagFilter min_f, mag_f;
    MTLSamplerMipFilter mip_f;
    MTLSamplerAddressMode addr_s, addr_t, addr_r;
    if (!bm_min_mag_filter(min_filter, &min_f) || !bm_min_mag_filter(mag_filter, &mag_f)) {
        bm_set_error("unsupported sampler min/mag filter");
        return BM_ERR_RANGE;
    }
    if (!bm_mip_filter_from_code(mip_filter, &mip_f)) {
        bm_set_error("unsupported sampler mip filter");
        return BM_ERR_RANGE;
    }
    if (!bm_address_mode_from_code(address_s, &addr_s)
        || !bm_address_mode_from_code(address_t, &addr_t)
        || !bm_address_mode_from_code(address_r, &addr_r)) {
        bm_set_error("unsupported sampler address mode");
        return BM_ERR_RANGE;
    }
    if (max_anisotropy < 1 || max_anisotropy > 16) {
        bm_set_error("max_anisotropy must be in 1..=16");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        MTLSamplerDescriptor *desc = [[MTLSamplerDescriptor alloc] init];
        desc.minFilter = min_f;
        desc.magFilter = mag_f;
        desc.mipFilter = mip_f;
        desc.sAddressMode = addr_s;
        desc.tAddressMode = addr_t;
        desc.rAddressMode = addr_r;
        desc.maxAnisotropy = (NSUInteger)max_anisotropy;
        id<MTLSamplerState> s = [dev newSamplerStateWithDescriptor:desc];
        if (s == nil) {
            bm_set_error("newSamplerStateWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_sampler = bm_keep(s);
    }
    return BM_OK;
}

int32_t bm_device_new_depth_stencil_state(
    uint64_t device, uint32_t compare, int32_t depth_write_enabled, uint64_t *out_state) {
    if (out_state == NULL) {
        bm_set_error("bm_device_new_depth_stencil_state: null out_state");
        return BM_ERR_INVALID;
    }
    *out_state = 0;
    MTLCompareFunction fn;
    switch (compare) {
        case BM_DEPTH_COMPARE_ALWAYS: fn = MTLCompareFunctionAlways; break;
        case BM_DEPTH_COMPARE_LESS: fn = MTLCompareFunctionLess; break;
        case BM_DEPTH_COMPARE_LESS_EQUAL: fn = MTLCompareFunctionLessEqual; break;
        case BM_DEPTH_COMPARE_GREATER: fn = MTLCompareFunctionGreater; break;
        case BM_DEPTH_COMPARE_GREATER_EQUAL: fn = MTLCompareFunctionGreaterEqual; break;
        default:
            bm_set_error("unsupported depth compare function");
            return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        MTLDepthStencilDescriptor *desc = [[MTLDepthStencilDescriptor alloc] init];
        desc.depthCompareFunction = fn;
        desc.depthWriteEnabled = depth_write_enabled ? YES : NO;
        id<MTLDepthStencilState> state = [dev newDepthStencilStateWithDescriptor:desc];
        if (state == nil) {
            bm_set_error("newDepthStencilStateWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_state = bm_keep(state);
    }
    return BM_OK;
}

static void bm_apply_blend_mode(MTLRenderPipelineColorAttachmentDescriptor *att, uint32_t blend_mode) {
    switch (blend_mode) {
        case BM_BLEND_OPAQUE:
            att.blendingEnabled = NO;
            break;
        case BM_BLEND_ALPHA:
            att.blendingEnabled = YES;
            att.rgbBlendOperation = MTLBlendOperationAdd;
            att.alphaBlendOperation = MTLBlendOperationAdd;
            att.sourceRGBBlendFactor = MTLBlendFactorSourceAlpha;
            att.destinationRGBBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            att.sourceAlphaBlendFactor = MTLBlendFactorSourceAlpha;
            att.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            break;
        case BM_BLEND_PREMULTIPLIED_ALPHA:
            att.blendingEnabled = YES;
            att.rgbBlendOperation = MTLBlendOperationAdd;
            att.alphaBlendOperation = MTLBlendOperationAdd;
            att.sourceRGBBlendFactor = MTLBlendFactorOne;
            att.destinationRGBBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            att.sourceAlphaBlendFactor = MTLBlendFactorOne;
            att.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            break;
        case BM_BLEND_ADDITIVE:
            att.blendingEnabled = YES;
            att.rgbBlendOperation = MTLBlendOperationAdd;
            att.alphaBlendOperation = MTLBlendOperationAdd;
            att.sourceRGBBlendFactor = MTLBlendFactorOne;
            att.destinationRGBBlendFactor = MTLBlendFactorOne;
            att.sourceAlphaBlendFactor = MTLBlendFactorOne;
            att.destinationAlphaBlendFactor = MTLBlendFactorOne;
            break;
        case BM_BLEND_COVER:
            att.blendingEnabled = YES;
            att.rgbBlendOperation = MTLBlendOperationAdd;
            att.alphaBlendOperation = MTLBlendOperationAdd;
            att.sourceRGBBlendFactor = MTLBlendFactorOne;
            att.destinationRGBBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            att.sourceAlphaBlendFactor = MTLBlendFactorZero;
            att.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            break;
        case BM_BLEND_TINT:
            att.blendingEnabled = YES;
            att.rgbBlendOperation = MTLBlendOperationAdd;
            att.alphaBlendOperation = MTLBlendOperationAdd;
            att.sourceRGBBlendFactor = MTLBlendFactorOne;
            att.destinationRGBBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            att.sourceAlphaBlendFactor = MTLBlendFactorZero;
            att.destinationAlphaBlendFactor = MTLBlendFactorOne;
            break;
        case BM_BLEND_SHADE:
            att.blendingEnabled = YES;
            att.rgbBlendOperation = MTLBlendOperationAdd;
            att.alphaBlendOperation = MTLBlendOperationAdd;
            att.sourceRGBBlendFactor = MTLBlendFactorZero;
            att.destinationRGBBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            att.sourceAlphaBlendFactor = MTLBlendFactorZero;
            att.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            break;
        case BM_BLEND_PEAK:
            att.blendingEnabled = YES;
            att.rgbBlendOperation = MTLBlendOperationMax;
            att.alphaBlendOperation = MTLBlendOperationMax;
            att.sourceRGBBlendFactor = MTLBlendFactorOne;
            att.destinationRGBBlendFactor = MTLBlendFactorOne;
            att.sourceAlphaBlendFactor = MTLBlendFactorOne;
            att.destinationAlphaBlendFactor = MTLBlendFactorOne;
            break;
        case BM_BLEND_STRAIGHT:
            att.blendingEnabled = YES;
            att.rgbBlendOperation = MTLBlendOperationAdd;
            att.alphaBlendOperation = MTLBlendOperationAdd;
            att.sourceRGBBlendFactor = MTLBlendFactorSourceAlpha;
            att.destinationRGBBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            att.sourceAlphaBlendFactor = MTLBlendFactorOne;
            att.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
            break;
        default:
            break;
    }
}

int32_t bm_device_new_render_pipeline_ex(
    uint64_t device,
    uint64_t vs_fn, uint64_t fs_fn,
    const uint32_t *color_formats, size_t color_count,
    uint32_t depth_format, uint32_t sample_count,
    const uint32_t *blend_modes, size_t blend_count,
    int32_t alpha_to_coverage,
    uint64_t *out_pipeline) {
    if (out_pipeline == NULL) {
        bm_set_error("bm_device_new_render_pipeline_ex: null out_pipeline");
        return BM_ERR_INVALID;
    }
    *out_pipeline = 0;
    if ((color_count == 0 && depth_format == 0) || color_count > 4 || (color_count > 0 && color_formats == NULL)) {
        bm_set_error("render pipeline requires 1..=4 color attachments (or depth-only)");
        return BM_ERR_RANGE;
    }
    if (blend_count != color_count || (blend_count > 0 && blend_modes == NULL)) {
        bm_set_error("blend_modes count must match color_formats count");
        return BM_ERR_RANGE;
    }
    if (!bm_valid_sample_count(sample_count)) {
        bm_set_error("sample_count must be 1, 2, 4, or 8");
        return BM_ERR_RANGE;
    }
    for (size_t i = 0; i < blend_count; i++) {
        if (blend_modes[i] > BM_BLEND_STRAIGHT) {
            bm_set_error("unsupported blend mode");
            return BM_ERR_RANGE;
        }
    }
    MTLPixelFormat depth_pf = MTLPixelFormatInvalid;
    if (depth_format != 0) {
        if (!bm_pixel_format_from_code(depth_format, &depth_pf) || !bm_is_depth_format(depth_pf)) {
            bm_set_error("depth_format must be 0 (none) or Depth32Float (7)");
            return BM_ERR_RANGE;
        }
    }
    MTLPixelFormat cformats[4];
    for (size_t i = 0; i < color_count; i++) {
        if (!bm_pixel_format_from_code(color_formats[i], &cformats[i]) || bm_is_depth_format(cformats[i])) {
            bm_set_error("invalid color attachment pixel format");
            return BM_ERR_RANGE;
        }
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        id<MTLFunction> vs = (__bridge id<MTLFunction>)(void *)(uintptr_t)vs_fn;
        id<MTLFunction> fs = (__bridge id<MTLFunction>)(void *)(uintptr_t)fs_fn;
        if (dev == nil || vs == nil || fs == nil) {
            bm_set_error("invalid device, vertex function, or fragment function handle");
            return BM_ERR_INVALID;
        }
        if (sample_count > 1 && ![dev supportsTextureSampleCount:(NSUInteger)sample_count]) {
            bm_set_error("device does not support requested sample_count");
            return BM_ERR_UNSUPPORTED;
        }
        MTLRenderPipelineDescriptor *desc = [[MTLRenderPipelineDescriptor alloc] init];
        desc.vertexFunction = vs;
        desc.fragmentFunction = fs;
        desc.rasterSampleCount = (NSUInteger)sample_count;
        desc.alphaToCoverageEnabled = alpha_to_coverage ? YES : NO;
        desc.depthAttachmentPixelFormat = depth_pf;
        for (size_t i = 0; i < color_count; i++) {
            MTLRenderPipelineColorAttachmentDescriptor *att = desc.colorAttachments[i];
            att.pixelFormat = cformats[i];
            bm_apply_blend_mode(att, blend_modes[i]);
        }
        NSError *err = nil;
        id<MTLRenderPipelineState> pipe = [dev newRenderPipelineStateWithDescriptor:desc error:&err];
        if (pipe == nil) {
            bm_set_nserror(err, "newRenderPipelineStateWithDescriptor failed");
            return BM_ERR_COMPILE;
        }
        *out_pipeline = bm_keep(pipe);
    }
    return BM_OK;
}

int32_t bm_device_new_render_pipeline(
    uint64_t device,
    uint64_t vs_fn, uint64_t fs_fn,
    const uint32_t *color_formats, size_t color_count,
    uint32_t depth_format, uint32_t sample_count,
    uint32_t blend_mode, int32_t alpha_to_coverage,
    uint64_t *out_pipeline) {
    if (out_pipeline == NULL) {
        bm_set_error("bm_device_new_render_pipeline: null out_pipeline");
        return BM_ERR_INVALID;
    }
    *out_pipeline = 0;
    if (color_formats == NULL || color_count == 0 || color_count > 4) {
        bm_set_error("render pipeline requires 1..=4 color attachments");
        return BM_ERR_RANGE;
    }
    if (!bm_valid_sample_count(sample_count)) {
        bm_set_error("sample_count must be 1, 2, 4, or 8");
        return BM_ERR_RANGE;
    }
    if (blend_mode > BM_BLEND_STRAIGHT) {
        bm_set_error("unsupported blend mode");
        return BM_ERR_RANGE;
    }
    MTLPixelFormat depth_pf = MTLPixelFormatInvalid;
    if (depth_format != 0) {
        if (!bm_pixel_format_from_code(depth_format, &depth_pf) || !bm_is_depth_format(depth_pf)) {
            bm_set_error("depth_format must be 0 (none) or Depth32Float (7)");
            return BM_ERR_RANGE;
        }
    }
    MTLPixelFormat cformats[4];
    for (size_t i = 0; i < color_count; i++) {
        if (!bm_pixel_format_from_code(color_formats[i], &cformats[i]) || bm_is_depth_format(cformats[i])) {
            bm_set_error("invalid color attachment pixel format");
            return BM_ERR_RANGE;
        }
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        id<MTLFunction> vs = (__bridge id<MTLFunction>)(void *)(uintptr_t)vs_fn;
        id<MTLFunction> fs = (__bridge id<MTLFunction>)(void *)(uintptr_t)fs_fn;
        if (dev == nil || vs == nil || fs == nil) {
            bm_set_error("invalid device, vertex function, or fragment function handle");
            return BM_ERR_INVALID;
        }
        if (sample_count > 1 && ![dev supportsTextureSampleCount:(NSUInteger)sample_count]) {
            bm_set_error("device does not support requested sample_count");
            return BM_ERR_UNSUPPORTED;
        }
        MTLRenderPipelineDescriptor *desc = [[MTLRenderPipelineDescriptor alloc] init];
        desc.vertexFunction = vs;
        desc.fragmentFunction = fs;
        desc.rasterSampleCount = (NSUInteger)sample_count;
        desc.alphaToCoverageEnabled = alpha_to_coverage ? YES : NO;
        desc.depthAttachmentPixelFormat = depth_pf;
        for (size_t i = 0; i < color_count; i++) {
            MTLRenderPipelineColorAttachmentDescriptor *att = desc.colorAttachments[i];
            att.pixelFormat = cformats[i];
            bm_apply_blend_mode(att, blend_mode);
        }
        NSError *err = nil;
        id<MTLRenderPipelineState> pipe = [dev newRenderPipelineStateWithDescriptor:desc error:&err];
        if (pipe == nil) {
            bm_set_nserror(err, "newRenderPipelineStateWithDescriptor failed");
            return BM_ERR_COMPILE;
        }
        *out_pipeline = bm_keep(pipe);
    }
    return BM_OK;
}

static BOOL bm_load_action_from_code(uint32_t code, MTLLoadAction *out) {
    switch (code) {
        case BM_LOAD_DONT_CARE: *out = MTLLoadActionDontCare; return YES;
        case BM_LOAD_LOAD: *out = MTLLoadActionLoad; return YES;
        case BM_LOAD_CLEAR: *out = MTLLoadActionClear; return YES;
        default: return NO;
    }
}

static BOOL bm_store_action_from_code(uint32_t code, MTLStoreAction *out) {
    switch (code) {
        case BM_STORE_DONT_CARE: *out = MTLStoreActionDontCare; return YES;
        case BM_STORE_STORE: *out = MTLStoreActionStore; return YES;
        case BM_STORE_MULTISAMPLE_RESOLVE: *out = MTLStoreActionMultisampleResolve; return YES;
        default: return NO;
    }
}

static double bm_u64_bits_to_double(uint64_t bits) {
    double v = 0.0;
    memcpy(&v, &bits, sizeof(v));
    return v;
}

int32_t bm_cb_new_render_encoder(
    uint64_t cb,
    const uint64_t *color_attachments, size_t color_words,
    uint64_t depth_texture, uint32_t depth_load_op, uint32_t depth_store_op, double clear_depth,
    uint64_t *out_encoder) {
    if (out_encoder == NULL) {
        bm_set_error("bm_cb_new_render_encoder: null out_encoder");
        return BM_ERR_INVALID;
    }
    *out_encoder = 0;
    if ((color_words == 0 && depth_texture == 0) || (color_words % 8) != 0 || (color_words > 0 && color_attachments == NULL)) {
        bm_set_error("color_attachments requires 1..=4 records of 8 u64 words (or depth-only)");
        return BM_ERR_RANGE;
    }
    size_t color_count = color_words / 8;
    if (color_count > 4) {
        bm_set_error("render pass supports 1..=4 color attachments");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        if (cmd == nil) {
            bm_set_error("invalid command buffer handle");
            return BM_ERR_INVALID;
        }
        MTLRenderPassDescriptor *rpd = [MTLRenderPassDescriptor renderPassDescriptor];
        for (size_t i = 0; i < color_count; i++) {
            const uint64_t *rec = color_attachments + i * 8;
            id<MTLTexture> tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)rec[0];
            id<MTLTexture> resolve_tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)rec[1];
            uint32_t load_code = (uint32_t)rec[2];
            uint32_t store_code = (uint32_t)rec[3];
            if (tex == nil) {
                bm_set_error("invalid color attachment texture handle");
                return BM_ERR_INVALID;
            }
            if (bm_is_depth_format([tex pixelFormat])) {
                bm_set_error("depth texture cannot be bound as a color attachment");
                return BM_ERR_RANGE;
            }
            MTLLoadAction la;
            MTLStoreAction sa;
            if (!bm_load_action_from_code(load_code, &la) || !bm_store_action_from_code(store_code, &sa)) {
                bm_set_error("invalid color attachment load/store action");
                return BM_ERR_RANGE;
            }
            if (sa == MTLStoreActionMultisampleResolve && resolve_tex == nil) {
                bm_set_error("multisample resolve store_op requires a resolve_texture");
                return BM_ERR_INVALID;
            }
            if (resolve_tex != nil) {
                if (sa != MTLStoreActionMultisampleResolve) {
                    bm_set_error("resolve_texture requires store_op MultisampleResolve");
                    return BM_ERR_RANGE;
                }
                if ([tex sampleCount] <= 1 || [resolve_tex sampleCount] != 1) {
                    bm_set_error("multisample resolve requires sampleCount > 1 source and sampleCount == 1 resolve texture");
                    return BM_ERR_RANGE;
                }
                if ([tex pixelFormat] != [resolve_tex pixelFormat] ||
                    [tex width] != [resolve_tex width] || [tex height] != [resolve_tex height]) {
                    bm_set_error("resolve_texture must match color attachment format and dimensions");
                    return BM_ERR_RANGE;
                }
            }
            MTLRenderPassColorAttachmentDescriptor *ca = rpd.colorAttachments[i];
            ca.texture = tex;
            ca.loadAction = la;
            ca.storeAction = sa;
            ca.clearColor = MTLClearColorMake(
                bm_u64_bits_to_double(rec[4]),
                bm_u64_bits_to_double(rec[5]),
                bm_u64_bits_to_double(rec[6]),
                bm_u64_bits_to_double(rec[7]));
            if (resolve_tex != nil) {
                ca.resolveTexture = resolve_tex;
            }
        }
        if (depth_texture != 0) {
            id<MTLTexture> dtex = (__bridge id<MTLTexture>)(void *)(uintptr_t)depth_texture;
            if (dtex == nil) {
                bm_set_error("invalid depth attachment texture handle");
                return BM_ERR_INVALID;
            }
            if (!bm_is_depth_format([dtex pixelFormat])) {
                bm_set_error("depth attachment requires a depth pixel format");
                return BM_ERR_RANGE;
            }
            MTLLoadAction dla;
            MTLStoreAction dsa;
            if (!bm_load_action_from_code(depth_load_op, &dla) ||
                !bm_store_action_from_code(depth_store_op, &dsa) ||
                dsa == MTLStoreActionMultisampleResolve) {
                bm_set_error("invalid depth attachment load/store action");
                return BM_ERR_RANGE;
            }
            rpd.depthAttachment.texture = dtex;
            rpd.depthAttachment.loadAction = dla;
            rpd.depthAttachment.storeAction = dsa;
            rpd.depthAttachment.clearDepth = clear_depth;
        }
        id<MTLRenderCommandEncoder> enc = [cmd renderCommandEncoderWithDescriptor:rpd];
        if (enc == nil) {
            bm_set_error("renderCommandEncoderWithDescriptor failed");
            return BM_ERR_API;
        }
        *out_encoder = bm_keep(enc);
    }
    return BM_OK;
}

int32_t bm_render_set_pipeline(uint64_t encoder, uint64_t pipeline) {
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLRenderPipelineState> pipe = (__bridge id<MTLRenderPipelineState>)(void *)(uintptr_t)pipeline;
        if (enc == nil || pipe == nil) {
            bm_set_error("invalid render encoder or pipeline handle");
            return BM_ERR_INVALID;
        }
        [enc setRenderPipelineState:pipe];
    }
    return BM_OK;
}

int32_t bm_render_set_depth_stencil_state(uint64_t encoder, uint64_t state) {
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLDepthStencilState> ds = (__bridge id<MTLDepthStencilState>)(void *)(uintptr_t)state;
        if (enc == nil || ds == nil) {
            bm_set_error("invalid render encoder or depth stencil state handle");
            return BM_ERR_INVALID;
        }
        [enc setDepthStencilState:ds];
    }
    return BM_OK;
}

int32_t bm_render_set_cull_mode(uint64_t encoder, uint32_t cull_mode) {
    MTLCullMode mode;
    switch (cull_mode) {
        case BM_CULL_NONE: mode = MTLCullModeNone; break;
        case BM_CULL_FRONT: mode = MTLCullModeFront; break;
        case BM_CULL_BACK: mode = MTLCullModeBack; break;
        default:
            bm_set_error("unsupported cull mode");
            return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid render encoder handle");
            return BM_ERR_INVALID;
        }
        [enc setCullMode:mode];
    }
    return BM_OK;
}

int32_t bm_render_set_viewport(
    uint64_t encoder, double x, double y, double width, double height, double znear, double zfar) {
    if (!isfinite(x) || !isfinite(y) || !isfinite(width) || !isfinite(height) ||
        !isfinite(znear) || !isfinite(zfar) || width <= 0.0 || height <= 0.0) {
        bm_set_error("viewport dimensions must be finite and positive");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid render encoder handle");
            return BM_ERR_INVALID;
        }
        MTLViewport vp = { x, y, width, height, znear, zfar };
        [enc setViewport:vp];
    }
    return BM_OK;
}

int32_t bm_render_set_scissor(uint64_t encoder, uint64_t x, uint64_t y, uint64_t width, uint64_t height) {
    if (width == 0 || height == 0) {
        bm_set_error("scissor dimensions must be positive");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid render encoder handle");
            return BM_ERR_INVALID;
        }
        MTLScissorRect sr = { (NSUInteger)x, (NSUInteger)y, (NSUInteger)width, (NSUInteger)height };
        [enc setScissorRect:sr];
    }
    return BM_OK;
}

int32_t bm_render_set_vertex_buffer(uint64_t encoder, uint64_t index, uint64_t buffer, uint64_t offset) {
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid render encoder or buffer handle");
            return BM_ERR_INVALID;
        }
        if (index >= 31) {
            bm_set_error("buffer index must be < 31");
            return BM_ERR_RANGE;
        }
        if (offset > (uint64_t)[buf length]) {
            bm_set_error("buffer offset out of range");
            return BM_ERR_RANGE;
        }
        [enc setVertexBuffer:buf offset:(NSUInteger)offset atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_render_set_fragment_buffer(uint64_t encoder, uint64_t index, uint64_t buffer, uint64_t offset) {
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid render encoder or buffer handle");
            return BM_ERR_INVALID;
        }
        if (index >= 31) {
            bm_set_error("buffer index must be < 31");
            return BM_ERR_RANGE;
        }
        if (offset > (uint64_t)[buf length]) {
            bm_set_error("buffer offset out of range");
            return BM_ERR_RANGE;
        }
        [enc setFragmentBuffer:buf offset:(NSUInteger)offset atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_render_set_vertex_bytes(uint64_t encoder, uint64_t index, const uint8_t *src, size_t len) {
    if (src == NULL && len > 0) {
        bm_set_error("bm_render_set_vertex_bytes: null source");
        return BM_ERR_INVALID;
    }
    if (len > 4096) {
        bm_set_error("setVertexBytes supports at most 4096 bytes");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid render encoder handle");
            return BM_ERR_INVALID;
        }
        if (index >= 31) {
            bm_set_error("buffer index must be < 31");
            return BM_ERR_RANGE;
        }
        [enc setVertexBytes:src length:len atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_render_set_fragment_bytes(uint64_t encoder, uint64_t index, const uint8_t *src, size_t len) {
    if (src == NULL && len > 0) {
        bm_set_error("bm_render_set_fragment_bytes: null source");
        return BM_ERR_INVALID;
    }
    if (len > 4096) {
        bm_set_error("setFragmentBytes supports at most 4096 bytes");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid render encoder handle");
            return BM_ERR_INVALID;
        }
        if (index >= 31) {
            bm_set_error("buffer index must be < 31");
            return BM_ERR_RANGE;
        }
        [enc setFragmentBytes:src length:len atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_render_set_fragment_texture(uint64_t encoder, uint64_t index, uint64_t texture) {
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLTexture> tex = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (enc == nil || tex == nil) {
            bm_set_error("invalid render encoder or texture handle");
            return BM_ERR_INVALID;
        }
        if (index >= 32) {
            bm_set_error("texture index must be < 32");
            return BM_ERR_RANGE;
        }
        [enc setFragmentTexture:tex atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_render_set_fragment_sampler(uint64_t encoder, uint64_t index, uint64_t sampler) {
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLSamplerState> s = (__bridge id<MTLSamplerState>)(void *)(uintptr_t)sampler;
        if (enc == nil || s == nil) {
            bm_set_error("invalid render encoder or sampler handle");
            return BM_ERR_INVALID;
        }
        if (index >= 16) {
            bm_set_error("sampler index must be < 16");
            return BM_ERR_RANGE;
        }
        [enc setFragmentSamplerState:s atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_render_set_vertex_texture(uint64_t encoder, uint64_t index, uint64_t texture) {
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLTexture> t = (__bridge id<MTLTexture>)(void *)(uintptr_t)texture;
        if (enc == nil || t == nil) {
            bm_set_error("invalid render encoder or texture handle");
            return BM_ERR_INVALID;
        }
        if (index >= 31) {
            bm_set_error("texture index must be < 31");
            return BM_ERR_RANGE;
        }
        [enc setVertexTexture:t atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_render_set_vertex_sampler(uint64_t encoder, uint64_t index, uint64_t sampler) {
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLSamplerState> s = (__bridge id<MTLSamplerState>)(void *)(uintptr_t)sampler;
        if (enc == nil || s == nil) {
            bm_set_error("invalid render encoder or sampler handle");
            return BM_ERR_INVALID;
        }
        if (index >= 16) {
            bm_set_error("sampler index must be < 16");
            return BM_ERR_RANGE;
        }
        [enc setVertexSamplerState:s atIndex:(NSUInteger)index];
    }
    return BM_OK;
}

int32_t bm_render_set_front_facing_winding(uint64_t encoder, uint32_t winding) {
    MTLWinding w;
    if (winding == 0) {
        w = MTLWindingClockwise;
    } else if (winding == 1) {
        w = MTLWindingCounterClockwise;
    } else {
        bm_set_error("unsupported front facing winding");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid render encoder handle");
            return BM_ERR_INVALID;
        }
        [enc setFrontFacingWinding:w];
    }
    return BM_OK;
}

static BOOL bm_primitive_type_from_code(uint32_t code, MTLPrimitiveType *out) {
    switch (code) {
        case BM_PRIM_POINT: *out = MTLPrimitiveTypePoint; return YES;
        case BM_PRIM_LINE: *out = MTLPrimitiveTypeLine; return YES;
        case BM_PRIM_LINE_STRIP: *out = MTLPrimitiveTypeLineStrip; return YES;
        case BM_PRIM_TRIANGLE: *out = MTLPrimitiveTypeTriangle; return YES;
        case BM_PRIM_TRIANGLE_STRIP: *out = MTLPrimitiveTypeTriangleStrip; return YES;
        default: return NO;
    }
}

int32_t bm_render_draw(
    uint64_t encoder, uint32_t prim_type, uint64_t vertex_start, uint64_t vertex_count, uint64_t instance_count) {
    MTLPrimitiveType pt;
    if (!bm_primitive_type_from_code(prim_type, &pt)) {
        bm_set_error("unsupported primitive type");
        return BM_ERR_RANGE;
    }
    if (vertex_count == 0 || instance_count == 0) {
        bm_set_error("vertex_count and instance_count must be nonzero");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid render encoder handle");
            return BM_ERR_INVALID;
        }
        [enc drawPrimitives:pt
                vertexStart:(NSUInteger)vertex_start
                vertexCount:(NSUInteger)vertex_count
              instanceCount:(NSUInteger)instance_count];
    }
    return BM_OK;
}

int32_t bm_render_draw_indexed(
    uint64_t encoder, uint32_t prim_type, uint64_t index_count, uint32_t index_type,
    uint64_t index_buffer, uint64_t index_buffer_offset, uint64_t instance_count) {
    MTLPrimitiveType pt;
    if (!bm_primitive_type_from_code(prim_type, &pt)) {
        bm_set_error("unsupported primitive type");
        return BM_ERR_RANGE;
    }
    MTLIndexType it;
    uint64_t elem_size;
    switch (index_type) {
        case BM_INDEX_UINT16: it = MTLIndexTypeUInt16; elem_size = 2; break;
        case BM_INDEX_UINT32: it = MTLIndexTypeUInt32; elem_size = 4; break;
        default:
            bm_set_error("unsupported index type");
            return BM_ERR_RANGE;
    }
    if (index_count == 0 || instance_count == 0) {
        bm_set_error("index_count and instance_count must be nonzero");
        return BM_ERR_RANGE;
    }
    if ((index_buffer_offset % elem_size) != 0) {
        bm_set_error("index_buffer_offset must be aligned to index element size");
        return BM_ERR_RANGE;
    }
    if (index_count > UINT64_MAX / elem_size) {
        bm_set_error("index byte count overflow");
        return BM_ERR_RANGE;
    }
    uint64_t index_bytes = index_count * elem_size;
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)index_buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid render encoder or index buffer handle");
            return BM_ERR_INVALID;
        }
        uint64_t total = (uint64_t)[buf length];
        if (index_buffer_offset > total || index_bytes > total - index_buffer_offset) {
            bm_set_error("index buffer range out of bounds");
            return BM_ERR_RANGE;
        }
        [enc drawIndexedPrimitives:pt
                        indexCount:(NSUInteger)index_count
                         indexType:it
                       indexBuffer:buf
                 indexBufferOffset:(NSUInteger)index_buffer_offset
                     instanceCount:(NSUInteger)instance_count];
    }
    return BM_OK;
}

int32_t bm_render_draw_instanced(
    uint64_t encoder, uint32_t prim_type, uint64_t vertex_start, uint64_t vertex_count,
    uint64_t instance_count, uint64_t base_instance) {
    MTLPrimitiveType pt;
    if (!bm_primitive_type_from_code(prim_type, &pt)) {
        bm_set_error("unsupported primitive type");
        return BM_ERR_RANGE;
    }
    if (vertex_count == 0 || instance_count == 0) {
        bm_set_error("vertex_count and instance_count must be nonzero");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid render encoder handle");
            return BM_ERR_INVALID;
        }
        [enc drawPrimitives:pt
                vertexStart:(NSUInteger)vertex_start
                vertexCount:(NSUInteger)vertex_count
              instanceCount:(NSUInteger)instance_count
               baseInstance:(NSUInteger)base_instance];
    }
    return BM_OK;
}

int32_t bm_render_draw_indexed_instanced(
    uint64_t encoder, uint32_t prim_type, uint64_t index_count, uint32_t index_type,
    uint64_t index_buffer, uint64_t index_buffer_offset,
    uint64_t instance_count, int64_t base_vertex, uint64_t base_instance) {
    MTLPrimitiveType pt;
    if (!bm_primitive_type_from_code(prim_type, &pt)) {
        bm_set_error("unsupported primitive type");
        return BM_ERR_RANGE;
    }
    MTLIndexType it;
    uint64_t elem_size;
    switch (index_type) {
        case BM_INDEX_UINT16: it = MTLIndexTypeUInt16; elem_size = 2; break;
        case BM_INDEX_UINT32: it = MTLIndexTypeUInt32; elem_size = 4; break;
        default:
            bm_set_error("unsupported index type");
            return BM_ERR_RANGE;
    }
    if (index_count == 0 || instance_count == 0) {
        bm_set_error("index_count and instance_count must be nonzero");
        return BM_ERR_RANGE;
    }
    if ((index_buffer_offset % elem_size) != 0) {
        bm_set_error("index_buffer_offset must be aligned to index element size");
        return BM_ERR_RANGE;
    }
    if (index_count > UINT64_MAX / elem_size) {
        bm_set_error("index byte count overflow");
        return BM_ERR_RANGE;
    }
    uint64_t index_bytes = index_count * elem_size;
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        id<MTLBuffer> buf = (__bridge id<MTLBuffer>)(void *)(uintptr_t)index_buffer;
        if (enc == nil || buf == nil) {
            bm_set_error("invalid render encoder or index buffer handle");
            return BM_ERR_INVALID;
        }
        uint64_t total = (uint64_t)[buf length];
        if (index_buffer_offset > total || index_bytes > total - index_buffer_offset) {
            bm_set_error("index buffer range out of bounds");
            return BM_ERR_RANGE;
        }
        [enc drawIndexedPrimitives:pt
                        indexCount:(NSUInteger)index_count
                         indexType:it
                       indexBuffer:buf
                 indexBufferOffset:(NSUInteger)index_buffer_offset
                     instanceCount:(NSUInteger)instance_count
                        baseVertex:(NSInteger)base_vertex
                      baseInstance:(NSUInteger)base_instance];
    }
    return BM_OK;
}

int32_t bm_render_end(uint64_t encoder) {
    @autoreleasepool {
        id<MTLRenderCommandEncoder> enc = (__bridge id<MTLRenderCommandEncoder>)(void *)(uintptr_t)encoder;
        if (enc == nil) {
            bm_set_error("invalid render encoder handle");
            return BM_ERR_INVALID;
        }
        [enc endEncoding];
    }
    return BM_OK;
}

// --- CAMetalLayer swapchain -----------------------------------------------------------------

static BOOL bm_layer_pixel_format(uint32_t format, MTLPixelFormat *out) {
    switch (format) {
        case BM_FORMAT_BGRA8_UNORM: *out = MTLPixelFormatBGRA8Unorm; return YES;
        case BM_FORMAT_BGRA8_UNORM_SRGB: *out = MTLPixelFormatBGRA8Unorm_sRGB; return YES;
        case BM_FORMAT_RGBA16_FLOAT: *out = MTLPixelFormatRGBA16Float; return YES;
        default: return NO;
    }
}

int32_t bm_layer_new(uint64_t device, uint32_t format, uint64_t *out_layer) {
    if (out_layer == NULL) {
        bm_set_error("bm_layer_new: null out_layer");
        return BM_ERR_INVALID;
    }
    *out_layer = 0;
    MTLPixelFormat pf;
    if (!bm_layer_pixel_format(format, &pf)) {
        bm_set_error("unsupported CAMetalLayer pixel format");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        CAMetalLayer *layer = [CAMetalLayer layer];
        if (layer == nil) {
            bm_set_error("CAMetalLayer allocation failed");
            return BM_ERR_API;
        }
        layer.device = dev;
        layer.pixelFormat = pf;
        *out_layer = bm_keep(layer);
    }
    return BM_OK;
}

int32_t bm_layer_create_from_ptr(uint64_t layer_ptr, uint64_t *out_layer) {
    if (out_layer == NULL) {
        bm_set_error("bm_layer_create_from_ptr: null out_layer");
        return BM_ERR_INVALID;
    }
    *out_layer = 0;
    if (layer_ptr == 0) {
        bm_set_error("null CAMetalLayer pointer");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id obj = (__bridge id)(void *)(uintptr_t)layer_ptr;
        if (![obj isKindOfClass:[CAMetalLayer class]]) {
            bm_set_error("pointer is not a CAMetalLayer");
            return BM_ERR_INVALID;
        }
        *out_layer = bm_keep(obj);
    }
    return BM_OK;
}

int32_t bm_layer_set_device(uint64_t layer, uint64_t device) {
    @autoreleasepool {
        CAMetalLayer *ml = (__bridge CAMetalLayer *)(void *)(uintptr_t)layer;
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (ml == nil || dev == nil) {
            bm_set_error("invalid layer or device handle");
            return BM_ERR_INVALID;
        }
        ml.device = dev;
    }
    return BM_OK;
}

int32_t bm_layer_set_pixel_format(uint64_t layer, uint32_t format) {
    MTLPixelFormat pf;
    if (!bm_layer_pixel_format(format, &pf)) {
        bm_set_error("unsupported CAMetalLayer pixel format");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        CAMetalLayer *ml = (__bridge CAMetalLayer *)(void *)(uintptr_t)layer;
        if (ml == nil) {
            bm_set_error("invalid layer handle");
            return BM_ERR_INVALID;
        }
        ml.pixelFormat = pf;
    }
    return BM_OK;
}

int32_t bm_layer_set_drawable_size(uint64_t layer, double width, double height) {
    if (!isfinite(width) || !isfinite(height) ||
        width <= 0.0 || height <= 0.0 || width > 16384.0 || height > 16384.0) {
        bm_set_error("drawable size must be finite and in (0, 16384]");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        CAMetalLayer *ml = (__bridge CAMetalLayer *)(void *)(uintptr_t)layer;
        if (ml == nil) {
            bm_set_error("invalid layer handle");
            return BM_ERR_INVALID;
        }
        ml.drawableSize = CGSizeMake((CGFloat)width, (CGFloat)height);
    }
    return BM_OK;
}

int32_t bm_layer_next_drawable(uint64_t layer, uint64_t *out_drawable) {
    if (out_drawable == NULL) {
        bm_set_error("bm_layer_next_drawable: null out_drawable");
        return BM_ERR_INVALID;
    }
    *out_drawable = 0;
    @autoreleasepool {
        CAMetalLayer *ml = (__bridge CAMetalLayer *)(void *)(uintptr_t)layer;
        if (ml == nil) {
            bm_set_error("invalid layer handle");
            return BM_ERR_INVALID;
        }
        if (ml.device == nil) {
            bm_set_error("CAMetalLayer has no assigned device");
            return BM_ERR_INVALID;
        }
        CGSize sz = ml.drawableSize;
        if (sz.width <= 0.0 || sz.height <= 0.0) {
            bm_set_error("CAMetalLayer drawable size must be positive");
            return BM_ERR_RANGE;
        }
        id<CAMetalDrawable> drawable = [ml nextDrawable];
        if (drawable == nil) {
            bm_set_error("CAMetalLayer nextDrawable returned nil");
            return BM_ERR_API;
        }
        *out_drawable = bm_keep(drawable);
    }
    return BM_OK;
}

int32_t bm_drawable_texture(uint64_t drawable, uint64_t *out_texture) {
    if (out_texture == NULL) {
        bm_set_error("bm_drawable_texture: null out_texture");
        return BM_ERR_INVALID;
    }
    *out_texture = 0;
    @autoreleasepool {
        id<CAMetalDrawable> d = (__bridge id<CAMetalDrawable>)(void *)(uintptr_t)drawable;
        if (d == nil) {
            bm_set_error("invalid drawable handle");
            return BM_ERR_INVALID;
        }
        id<MTLTexture> tex = [d texture];
        if (tex == nil) {
            bm_set_error("drawable returned nil texture");
            return BM_ERR_API;
        }
        *out_texture = bm_keep(tex);
    }
    return BM_OK;
}

int32_t bm_cb_present_drawable(uint64_t cb, uint64_t drawable) {
    @autoreleasepool {
        id<MTLCommandBuffer> cmd = (__bridge id<MTLCommandBuffer>)(void *)(uintptr_t)cb;
        id<CAMetalDrawable> d = (__bridge id<CAMetalDrawable>)(void *)(uintptr_t)drawable;
        if (cmd == nil || d == nil) {
            bm_set_error("invalid command buffer or drawable handle");
            return BM_ERR_INVALID;
        }
        [cmd presentDrawable:d];
    }
    return BM_OK;
}

// --- IOSurface zero-copy surfaces ----------------------------------------------------------

static const uint32_t BM_IOSURFACE_PIXFMT_NV12_VIDEO = UINT32_C(0x34323076); // '420v'
static const uint32_t BM_IOSURFACE_PIXFMT_NV12_FULL  = UINT32_C(0x34323066); // '420f'
static const uint32_t BM_IOSURFACE_PIXFMT_BGRA8      = UINT32_C(0x42475241); // 'BGRA'
static const uint64_t BM_IOSURFACE_MAX_DIM = 4096;

@interface BmIoSurfaceBox : NSObject {
@public
    IOSurfaceRef _surface;
    BOOL _locked;
    IOSurfaceLockOptions _lockOptions;
}
- (instancetype)initWithRetainedSurface:(IOSurfaceRef)surface;
@end

@implementation BmIoSurfaceBox
- (instancetype)initWithRetainedSurface:(IOSurfaceRef)surface {
    self = [super init];
    if (self != nil) {
        _surface = surface;
        _locked = NO;
        _lockOptions = 0;
    }
    return self;
}
- (void)dealloc {
    if (_surface != NULL) {
        if (_locked) {
            IOSurfaceUnlock(_surface, _lockOptions, NULL);
            _locked = NO;
        }
        CFRelease(_surface);
        _surface = NULL;
    }
}
@end

static size_t bm_align_up(size_t value, size_t align) {
    size_t rem = value % align;
    return rem == 0 ? value : (value + (align - rem));
}

static uint64_t bm_iosurface_effective_plane_count(IOSurfaceRef surface) {
    size_t n = IOSurfaceGetPlaneCount(surface);
    return n == 0 ? 1 : (uint64_t)n;
}

static BOOL bm_iosurface_plane_info(
    IOSurfaceRef surface,
    uint64_t plane,
    size_t *out_w,
    size_t *out_h,
    size_t *out_bpr,
    size_t *out_bpe) {
    if (surface == NULL) return NO;
    size_t raw_count = IOSurfaceGetPlaneCount(surface);
    if (raw_count == 0) {
        if (plane != 0) return NO;
        if (out_w != NULL) *out_w = IOSurfaceGetWidth(surface);
        if (out_h != NULL) *out_h = IOSurfaceGetHeight(surface);
        if (out_bpr != NULL) *out_bpr = IOSurfaceGetBytesPerRow(surface);
        if (out_bpe != NULL) *out_bpe = IOSurfaceGetBytesPerElement(surface);
        return YES;
    }
    if (plane >= (uint64_t)raw_count) return NO;
    if (out_w != NULL) *out_w = IOSurfaceGetWidthOfPlane(surface, (size_t)plane);
    if (out_h != NULL) *out_h = IOSurfaceGetHeightOfPlane(surface, (size_t)plane);
    if (out_bpr != NULL) *out_bpr = IOSurfaceGetBytesPerRowOfPlane(surface, (size_t)plane);
    if (out_bpe != NULL) *out_bpe = IOSurfaceGetBytesPerElementOfPlane(surface, (size_t)plane);
    return YES;
}

static void *bm_iosurface_plane_base(IOSurfaceRef surface, uint64_t plane) {
    if (IOSurfaceGetPlaneCount(surface) == 0) {
        return IOSurfaceGetBaseAddress(surface);
    }
    return IOSurfaceGetBaseAddressOfPlane(surface, (size_t)plane);
}

int32_t bm_iosurface_new_planar_nv12(uint64_t width, uint64_t height, int32_t full_range, uint64_t *out_surface) {
    if (out_surface == NULL) {
        bm_set_error("bm_iosurface_new_planar_nv12: null out_surface");
        return BM_ERR_INVALID;
    }
    *out_surface = 0;
    if (width < 2 || height < 2 || width > BM_IOSURFACE_MAX_DIM || height > BM_IOSURFACE_MAX_DIM) {
        bm_set_error("NV12 IOSurface dimensions must be in 2..=4096");
        return BM_ERR_RANGE;
    }
    if ((width & 1u) != 0 || (height & 1u) != 0) {
        bm_set_error("NV12 IOSurface dimensions must be even");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        size_t y_w = (size_t)width;
        size_t y_h = (size_t)height;
        size_t uv_w = y_w / 2;
        size_t uv_h = y_h / 2;
        size_t y_bpr = bm_align_up(y_w, 64);
        size_t uv_bpr = bm_align_up(uv_w * 2, 64);
        size_t y_size = y_bpr * y_h;
        size_t uv_offset = bm_align_up(y_size, 64);
        size_t uv_size = uv_bpr * uv_h;
        size_t alloc_size = uv_offset + uv_size;
        uint32_t pixfmt = full_range ? BM_IOSURFACE_PIXFMT_NV12_FULL : BM_IOSURFACE_PIXFMT_NV12_VIDEO;
        NSDictionary *y_plane = @{
            (__bridge NSString *)kIOSurfacePlaneWidth: @(y_w),
            (__bridge NSString *)kIOSurfacePlaneHeight: @(y_h),
            (__bridge NSString *)kIOSurfacePlaneBytesPerElement: @(1),
            (__bridge NSString *)kIOSurfacePlaneBytesPerRow: @(y_bpr),
            (__bridge NSString *)kIOSurfacePlaneOffset: @(0),
            (__bridge NSString *)kIOSurfacePlaneSize: @(y_size),
        };
        NSDictionary *uv_plane = @{
            (__bridge NSString *)kIOSurfacePlaneWidth: @(uv_w),
            (__bridge NSString *)kIOSurfacePlaneHeight: @(uv_h),
            (__bridge NSString *)kIOSurfacePlaneBytesPerElement: @(2),
            (__bridge NSString *)kIOSurfacePlaneBytesPerRow: @(uv_bpr),
            (__bridge NSString *)kIOSurfacePlaneOffset: @(uv_offset),
            (__bridge NSString *)kIOSurfacePlaneSize: @(uv_size),
        };
        NSDictionary *props = @{
            (__bridge NSString *)kIOSurfaceWidth: @(y_w),
            (__bridge NSString *)kIOSurfaceHeight: @(y_h),
            (__bridge NSString *)kIOSurfacePixelFormat: @(pixfmt),
            (__bridge NSString *)kIOSurfaceBytesPerElement: @(1),
            (__bridge NSString *)kIOSurfaceAllocSize: @(alloc_size),
            (__bridge NSString *)kIOSurfacePlaneInfo: @[y_plane, uv_plane],
        };
        IOSurfaceRef surface = IOSurfaceCreate((__bridge CFDictionaryRef)props);
        if (surface == NULL) {
            bm_set_error("IOSurfaceCreate failed for planar NV12 surface");
            return BM_ERR_API;
        }
        BmIoSurfaceBox *box = [[BmIoSurfaceBox alloc] initWithRetainedSurface:surface];
        if (box == nil) {
            CFRelease(surface);
            bm_set_error("BmIoSurfaceBox allocation failed");
            return BM_ERR_API;
        }
        *out_surface = bm_keep(box);
    }
    return BM_OK;
}

int32_t bm_iosurface_new_bgra8(uint64_t width, uint64_t height, uint64_t *out_surface) {
    if (out_surface == NULL) {
        bm_set_error("bm_iosurface_new_bgra8: null out_surface");
        return BM_ERR_INVALID;
    }
    *out_surface = 0;
    if (width == 0 || height == 0 || width > BM_IOSURFACE_MAX_DIM || height > BM_IOSURFACE_MAX_DIM) {
        bm_set_error("BGRA8 IOSurface dimensions must be in 1..=4096");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        size_t w = (size_t)width;
        size_t h = (size_t)height;
        size_t bpr = bm_align_up(w * 4, 64);
        size_t alloc_size = bpr * h;
        NSDictionary *props = @{
            (__bridge NSString *)kIOSurfaceWidth: @(w),
            (__bridge NSString *)kIOSurfaceHeight: @(h),
            (__bridge NSString *)kIOSurfaceBytesPerElement: @(4),
            (__bridge NSString *)kIOSurfaceBytesPerRow: @(bpr),
            (__bridge NSString *)kIOSurfaceAllocSize: @(alloc_size),
            (__bridge NSString *)kIOSurfacePixelFormat: @(BM_IOSURFACE_PIXFMT_BGRA8),
        };
        IOSurfaceRef surface = IOSurfaceCreate((__bridge CFDictionaryRef)props);
        if (surface == NULL) {
            bm_set_error("IOSurfaceCreate failed for BGRA8 surface");
            return BM_ERR_API;
        }
        BmIoSurfaceBox *box = [[BmIoSurfaceBox alloc] initWithRetainedSurface:surface];
        if (box == nil) {
            CFRelease(surface);
            bm_set_error("BmIoSurfaceBox allocation failed");
            return BM_ERR_API;
        }
        *out_surface = bm_keep(box);
    }
    return BM_OK;
}

int32_t bm_iosurface_from_ptr(uint64_t surface_ptr, uint64_t *out_surface) {
    if (out_surface == NULL) {
        bm_set_error("bm_iosurface_from_ptr: null out_surface");
        return BM_ERR_INVALID;
    }
    *out_surface = 0;
    if (surface_ptr == 0) {
        bm_set_error("null IOSurfaceRef pointer");
        return BM_ERR_INVALID;
    }
    CFTypeRef cf = (CFTypeRef)(void *)(uintptr_t)surface_ptr;
    if (CFGetTypeID(cf) != IOSurfaceGetTypeID()) {
        bm_set_error("pointer is not an IOSurfaceRef");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        IOSurfaceRef surface = (IOSurfaceRef)CFRetain(cf);
        BmIoSurfaceBox *box = [[BmIoSurfaceBox alloc] initWithRetainedSurface:surface];
        if (box == nil) {
            CFRelease(surface);
            bm_set_error("BmIoSurfaceBox allocation failed");
            return BM_ERR_API;
        }
        *out_surface = bm_keep(box);
    }
    return BM_OK;
}

int32_t bm_iosurface_from_id(uint32_t global_id, uint64_t *out_surface) {
    if (out_surface == NULL) {
        bm_set_error("bm_iosurface_from_id: null out_surface");
        return BM_ERR_INVALID;
    }
    *out_surface = 0;
    if (global_id == 0) {
        bm_set_error("IOSurface global ID must be nonzero");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        IOSurfaceRef surface = IOSurfaceLookup((IOSurfaceID)global_id);
        if (surface == NULL) {
            bm_set_error("IOSurfaceLookup returned NULL for ID");
            return BM_ERR_API;
        }
        BmIoSurfaceBox *box = [[BmIoSurfaceBox alloc] initWithRetainedSurface:surface];
        if (box == nil) {
            CFRelease(surface);
            bm_set_error("BmIoSurfaceBox allocation failed");
            return BM_ERR_API;
        }
        *out_surface = bm_keep(box);
    }
    return BM_OK;
}

static BmIoSurfaceBox *bm_iosurface_box(uint64_t handle) {
    id obj = (__bridge id)(void *)(uintptr_t)handle;
    if (obj == nil || ![obj isKindOfClass:[BmIoSurfaceBox class]]) {
        return nil;
    }
    return (BmIoSurfaceBox *)obj;
}

uint32_t bm_iosurface_id(uint64_t surface) {
    BmIoSurfaceBox *box = bm_iosurface_box(surface);
    if (box == nil || box->_surface == NULL) return 0;
    return (uint32_t)IOSurfaceGetID(box->_surface);
}

uint64_t bm_iosurface_plane_count(uint64_t surface) {
    BmIoSurfaceBox *box = bm_iosurface_box(surface);
    if (box == nil || box->_surface == NULL) return 0;
    return bm_iosurface_effective_plane_count(box->_surface);
}

uint64_t bm_iosurface_plane_width(uint64_t surface, uint64_t plane) {
    BmIoSurfaceBox *box = bm_iosurface_box(surface);
    size_t w = 0;
    if (box == nil || !bm_iosurface_plane_info(box->_surface, plane, &w, NULL, NULL, NULL)) return 0;
    return (uint64_t)w;
}

uint64_t bm_iosurface_plane_height(uint64_t surface, uint64_t plane) {
    BmIoSurfaceBox *box = bm_iosurface_box(surface);
    size_t h = 0;
    if (box == nil || !bm_iosurface_plane_info(box->_surface, plane, NULL, &h, NULL, NULL)) return 0;
    return (uint64_t)h;
}

uint64_t bm_iosurface_plane_bytes_per_row(uint64_t surface, uint64_t plane) {
    BmIoSurfaceBox *box = bm_iosurface_box(surface);
    size_t bpr = 0;
    if (box == nil || !bm_iosurface_plane_info(box->_surface, plane, NULL, NULL, &bpr, NULL)) return 0;
    return (uint64_t)bpr;
}

int32_t bm_iosurface_lock(uint64_t surface, int32_t read_only) {
    BmIoSurfaceBox *box = bm_iosurface_box(surface);
    if (box == nil || box->_surface == NULL) {
        bm_set_error("invalid IOSurface handle");
        return BM_ERR_INVALID;
    }
    if (box->_locked) {
        bm_set_error("IOSurface is already locked");
        return BM_ERR_INVALID;
    }
    IOSurfaceLockOptions opts = read_only ? kIOSurfaceLockReadOnly : 0;
    kern_return_t kr = IOSurfaceLock(box->_surface, opts, NULL);
    if (kr != KERN_SUCCESS) {
        bm_set_error("IOSurfaceLock failed");
        return BM_ERR_API;
    }
    box->_locked = YES;
    box->_lockOptions = opts;
    return BM_OK;
}

int32_t bm_iosurface_unlock(uint64_t surface) {
    BmIoSurfaceBox *box = bm_iosurface_box(surface);
    if (box == nil || box->_surface == NULL) {
        bm_set_error("invalid IOSurface handle");
        return BM_ERR_INVALID;
    }
    if (!box->_locked) {
        bm_set_error("IOSurface is not locked");
        return BM_ERR_INVALID;
    }
    kern_return_t kr = IOSurfaceUnlock(box->_surface, box->_lockOptions, NULL);
    if (kr != KERN_SUCCESS) {
        bm_set_error("IOSurfaceUnlock failed");
        return BM_ERR_API;
    }
    box->_locked = NO;
    box->_lockOptions = 0;
    return BM_OK;
}

static int32_t bm_iosurface_plane_copy_validate(
    uint64_t surface,
    uint64_t plane,
    size_t len,
    BOOL for_write,
    BmIoSurfaceBox **out_box,
    size_t *out_h,
    size_t *out_row_bytes,
    size_t *out_bpr,
    uint8_t **out_base) {
    BmIoSurfaceBox *box = bm_iosurface_box(surface);
    if (box == nil || box->_surface == NULL) {
        bm_set_error("invalid IOSurface handle");
        return BM_ERR_INVALID;
    }
    if (!box->_locked) {
        bm_set_error("IOSurface must be locked before plane access");
        return BM_ERR_INVALID;
    }
    if (for_write && (box->_lockOptions & kIOSurfaceLockReadOnly) != 0) {
        bm_set_error("IOSurface is locked read-only");
        return BM_ERR_INVALID;
    }
    size_t pw = 0, ph = 0, bpr = 0, bpe = 0;
    if (!bm_iosurface_plane_info(box->_surface, plane, &pw, &ph, &bpr, &bpe)) {
        bm_set_error("IOSurface plane index out of range");
        return BM_ERR_RANGE;
    }
    if (pw == 0 || ph == 0 || bpe == 0 || pw > SIZE_MAX / bpe) {
        bm_set_error("invalid IOSurface plane geometry");
        return BM_ERR_RANGE;
    }
    size_t row_bytes = pw * bpe;
    if (bpr < row_bytes || ph > SIZE_MAX / row_bytes) {
        bm_set_error("invalid IOSurface plane stride");
        return BM_ERR_RANGE;
    }
    if (len != row_bytes * ph) {
        bm_set_error("plane buffer length does not match width * height * bytes_per_element");
        return BM_ERR_RANGE;
    }
    void *base = bm_iosurface_plane_base(box->_surface, plane);
    if (base == NULL) {
        bm_set_error("IOSurface plane base address is NULL");
        return BM_ERR_API;
    }
    *out_box = box;
    *out_h = ph;
    *out_row_bytes = row_bytes;
    *out_bpr = bpr;
    *out_base = (uint8_t *)base;
    return BM_OK;
}

int32_t bm_iosurface_write_plane(uint64_t surface, uint64_t plane, const uint8_t *src, size_t len) {
    if (src == NULL) {
        bm_set_error("bm_iosurface_write_plane: null source");
        return BM_ERR_INVALID;
    }
    BmIoSurfaceBox *box = nil;
    size_t h = 0, row_bytes = 0, bpr = 0;
    uint8_t *base = NULL;
    int32_t rc = bm_iosurface_plane_copy_validate(surface, plane, len, YES, &box, &h, &row_bytes, &bpr, &base);
    if (rc != BM_OK) return rc;
    for (size_t row = 0; row < h; row++) {
        memcpy(base + row * bpr, src + row * row_bytes, row_bytes);
    }
    return BM_OK;
}

int32_t bm_iosurface_read_plane(uint64_t surface, uint64_t plane, uint8_t *dst, size_t len) {
    if (dst == NULL) {
        bm_set_error("bm_iosurface_read_plane: null destination");
        return BM_ERR_INVALID;
    }
    BmIoSurfaceBox *box = nil;
    size_t h = 0, row_bytes = 0, bpr = 0;
    uint8_t *base = NULL;
    int32_t rc = bm_iosurface_plane_copy_validate(surface, plane, len, NO, &box, &h, &row_bytes, &bpr, &base);
    if (rc != BM_OK) return rc;
    for (size_t row = 0; row < h; row++) {
        memcpy(dst + row * row_bytes, base + row * bpr, row_bytes);
    }
    return BM_OK;
}

int32_t bm_device_new_texture_from_iosurface(
    uint64_t device, uint64_t surface, uint64_t plane,
    uint32_t format, uint64_t width, uint64_t height,
    uint64_t *out_texture) {
    if (out_texture == NULL) {
        bm_set_error("bm_device_new_texture_from_iosurface: null out_texture");
        return BM_ERR_INVALID;
    }
    *out_texture = 0;
    if (width == 0 || height == 0 || width > BM_IOSURFACE_MAX_DIM || height > BM_IOSURFACE_MAX_DIM) {
        bm_set_error("IOSurface texture dimensions must be in 1..=4096");
        return BM_ERR_RANGE;
    }
    MTLPixelFormat pf;
    if (!bm_pixel_format_from_code(format, &pf) || bm_is_depth_format(pf)) {
        bm_set_error("unsupported IOSurface texture format");
        return BM_ERR_RANGE;
    }
    NSUInteger bpp = bm_bpp_for_pixel_format(pf);
    if (bpp == 0) {
        bm_set_error("unsupported IOSurface texture pixel format");
        return BM_ERR_RANGE;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        BmIoSurfaceBox *box = bm_iosurface_box(surface);
        if (dev == nil || box == nil || box->_surface == NULL) {
            bm_set_error("invalid device or IOSurface handle");
            return BM_ERR_INVALID;
        }
        size_t pw = 0, ph = 0, pbpr = 0, pbpe = 0;
        if (!bm_iosurface_plane_info(box->_surface, plane, &pw, &ph, &pbpr, &pbpe)) {
            bm_set_error("IOSurface plane index out of range");
            return BM_ERR_RANGE;
        }
        if (width != (uint64_t)pw || height != (uint64_t)ph) {
            bm_set_error("texture dimensions do not match IOSurface plane dimensions");
            return BM_ERR_RANGE;
        }
        if (pbpe != 0 && (size_t)bpp != pbpe) {
            bm_set_error("texture format byte width does not match IOSurface plane element size");
            return BM_ERR_RANGE;
        }
        if (width > SIZE_MAX / (size_t)bpp || pbpr < (size_t)width * (size_t)bpp) {
            bm_set_error("IOSurface plane stride is smaller than texture row width");
            return BM_ERR_RANGE;
        }
        MTLTextureDescriptor *desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:pf
                                                                                        width:(NSUInteger)width
                                                                                       height:(NSUInteger)height
                                                                                    mipmapped:NO];
        desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite | MTLTextureUsageRenderTarget;
        desc.storageMode = MTLStorageModeShared;
        id<MTLTexture> tex = [dev newTextureWithDescriptor:desc iosurface:box->_surface plane:(NSUInteger)plane];
        if (tex == nil) {
            bm_set_error("newTextureWithDescriptor:iosurface:plane: failed");
            return BM_ERR_API;
        }
        *out_texture = bm_keep(tex);
    }
    return BM_OK;
}

// --- Capture --------------------------------------------------------------------------------

int32_t bm_capture_supported(void) {
    @autoreleasepool {
        MTLCaptureManager *mgr = [MTLCaptureManager sharedCaptureManager];
        return [mgr supportsDestination:MTLCaptureDestinationGPUTraceDocument] ? 1 : 0;
    }
}

int32_t bm_device_start_capture(uint64_t device, const uint8_t *path, size_t path_len) {
    if (path == NULL || path_len == 0) {
        bm_set_error("bm_device_start_capture: empty path");
        return BM_ERR_INVALID;
    }
    @autoreleasepool {
        id<MTLDevice> dev = (__bridge id<MTLDevice>)(void *)(uintptr_t)device;
        if (dev == nil) {
            bm_set_error("invalid device handle");
            return BM_ERR_INVALID;
        }
        NSString *p = [[NSString alloc] initWithBytes:path length:path_len encoding:NSUTF8StringEncoding];
        if (p == nil) {
            bm_set_error("capture path is not valid UTF-8");
            return BM_ERR_INVALID;
        }
        MTLCaptureManager *mgr = [MTLCaptureManager sharedCaptureManager];
        if (![mgr supportsDestination:MTLCaptureDestinationGPUTraceDocument]) {
            bm_set_error("GPU trace capture is not supported in this process");
            return BM_ERR_UNSUPPORTED;
        }
        MTLCaptureDescriptor *desc = [[MTLCaptureDescriptor alloc] init];
        desc.captureObject = dev;
        desc.destination = MTLCaptureDestinationGPUTraceDocument;
        desc.outputURL = [NSURL fileURLWithPath:p];
        NSError *err = nil;
        if (![mgr startCaptureWithDescriptor:desc error:&err]) {
            bm_set_nserror(err, "startCaptureWithDescriptor failed");
            return BM_ERR_API;
        }
    }
    return BM_OK;
}

int32_t bm_stop_capture(void) {
    @autoreleasepool {
        MTLCaptureManager *mgr = [MTLCaptureManager sharedCaptureManager];
        [mgr stopCapture];
    }
    return BM_OK;
}

void bm_release(uint64_t handle) {
    if (handle == 0) return;
    @autoreleasepool {
        id obj = (__bridge_transfer id)(void *)(uintptr_t)handle;
        (void)obj;
    }
}
