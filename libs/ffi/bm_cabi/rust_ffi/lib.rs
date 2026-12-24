//! MIT-licensed Rust FFI bindings for `bm_cabi` (`include/bm_gpui.h`).
//! Zero external dependencies; matches `BmFrameView` and `BmIOSurfaceInfo` byte-for-byte on 64-bit targets.

use core::ffi::c_void;

pub const BM_ABI_VERSION: u32 = 4;

pub const BM_WIDGET_CHARTS: u32 = 0;
pub const BM_WIDGET_NODEGRAPH: u32 = 1;
pub const BM_WIDGET_OPTICS: u32 = 2;
pub const BM_WIDGET_DOCK: u32 = 3;
pub const BM_WIDGET_TIMELINE: u32 = 4;
pub const BM_WIDGET_DEVTOOLS: u32 = 5;
pub const BM_WIDGET_CANVAS_PRO: u32 = 6;
pub const BM_WIDGET_MARKDOWN: u32 = 7;
pub const BM_WIDGET_TREE: u32 = 8;
pub const BM_WIDGET_EFFECTS_SUMMARY: u32 = 9;
pub const BM_WIDGET_COUNT: u32 = 10;

pub const BM_THEME_OBSIDIAN: u32 = 0;
pub const BM_THEME_PAPER_LIGHT: u32 = 1;
pub const BM_THEME_HIGH_CONTRAST: u32 = 2;
pub const BM_THEME_INDUSTRIAL: u32 = 3;
pub const BM_THEME_COUNT: u32 = 4;

pub const BM_POINTER_MOVE: u32 = 0;
pub const BM_POINTER_DOWN: u32 = 1;
pub const BM_POINTER_UP: u32 = 2;

pub const BM_MOD_SHIFT: u32 = 1;
pub const BM_MOD_CTRL: u32 = 2;
pub const BM_MOD_ALT: u32 = 4;
pub const BM_MOD_META: u32 = 8;

pub const BM_OK: i32 = 0;
pub const BM_ERR_INVALID_HANDLE: i32 = -1;
pub const BM_ERR_INVALID_ARG: i32 = -2;
pub const BM_ERR_GPU: i32 = -3;
pub const BM_ERR_CAPACITY: i32 = -4;
pub const BM_ERR_NULL_OUT: i32 = -5;

pub const BM_SIGNAL_THEME_ID: u32 = 0;
pub const BM_SIGNAL_PARAM_SCALAR: u32 = 1;
pub const BM_SIGNAL_DIRTY_EPOCH: u32 = 2;
pub const BM_SIGNAL_SELECTED_INDEX: u32 = 3;
pub const BM_SIGNAL_DERIVED_SUMMARY: u32 = 4;
pub const BM_SIGNAL_COUNT: u32 = 5;

pub const BM_SIGNAL_SRC_HOST: u32 = 0;
pub const BM_SIGNAL_SRC_BLOOD: u32 = 1;
pub const BM_SIGNAL_SRC_DERIVED: u32 = 2;

#[repr(C)]
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct BmSignalEvent {
    pub signal_id: u32,
    pub source: u32,
    pub value: i64,
    pub epoch: u64,
}

#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct BmFrameView {
    pub pixels_bgra: *const u8,
    pub width: u32,
    pub height: u32,
    pub stride_bytes: u32,
    pub mtl_texture_ptr: *const c_void,
    pub iosurface_id: u32,
    pub dirty: u8,
    pub gpu_us: u32,
    pub heap_allocs: u64,
}

impl Default for BmFrameView {
    fn default() -> Self {
        Self {
            pixels_bgra: core::ptr::null(),
            width: 0,
            height: 0,
            stride_bytes: 0,
            mtl_texture_ptr: core::ptr::null(),
            iosurface_id: 0,
            dirty: 0,
            gpu_us: 0,
            heap_allocs: 0,
        }
    }
}

#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct BmIOSurfaceInfo {
    pub iosurface_id: u32,
    pub iosurface_bytes_per_row: u32,
    pub mtl_texture_ptr: *const c_void,
    pub width: u32,
    pub height: u32,
    pub skip_readback: u8,
    pub reserved: [u8; 7],
}

impl Default for BmIOSurfaceInfo {
    fn default() -> Self {
        Self {
            iosurface_id: 0,
            iosurface_bytes_per_row: 0,
            mtl_texture_ptr: core::ptr::null(),
            width: 0,
            height: 0,
            skip_readback: 0,
            reserved: [0; 7],
        }
    }
}

extern "C" {
    pub fn bm_abi_version() -> u32;
    pub fn bm_surface_create(widget_kind: u32, width: u32, height: u32, scale: f32) -> u64;
    pub fn bm_surface_resize(handle: u64, width: u32, height: u32, scale: f32) -> i32;
    pub fn bm_surface_pointer(handle: u64, kind: u32, x: f32, y: f32, mods: u32) -> i32;
    pub fn bm_surface_scroll(handle: u64, dx: f32, dy: f32) -> i32;
    pub fn bm_surface_key(handle: u64, keycode: u32, mods: u32) -> i32;
    pub fn bm_surface_set_theme(handle: u64, theme_id: u32) -> i32;
    pub fn bm_surface_set_skip_readback(handle: u64, skip: u32) -> i32;
    pub fn bm_surface_iosurface_info(handle: u64, out_info: *mut BmIOSurfaceInfo) -> i32;
    pub fn bm_surface_get_mtl_texture(handle: u64, out_ptr: *mut *const c_void) -> i32;
    pub fn bm_surface_get_iosurface_ref(handle: u64, out_ptr: *mut *const c_void) -> i32;
    pub fn bm_surface_sync_signal(handle: u64, signal_id: u32, value: i64) -> i32;
    pub fn bm_surface_get_signal(handle: u64, signal_id: u32, out_value: *mut i64) -> i32;
    pub fn bm_surface_poll_signal_events(
        handle: u64,
        out_events: *mut BmSignalEvent,
        max_events: u32,
        out_count: *mut u32,
    ) -> i32;
    pub fn bm_surface_step_and_render(
        handle: u64,
        dt_ms: f32,
        out_frame: *mut BmFrameView,
    ) -> i32;
    pub fn bm_surface_destroy(handle: u64) -> i32;
    pub fn bm_driver_snapshot_json(
        handle: u64,
        out_buf: *mut u8,
        out_cap: u32,
        out_len: *mut u32,
    ) -> i32;
    pub fn bm_driver_compact_snapshot(
        handle: u64,
        out_buf: *mut u8,
        out_cap: u32,
        out_len: *mut u32,
    ) -> i32;
    pub fn bm_driver_exec_json(
        handle: u64,
        cmd_ptr: *const u8,
        cmd_len: u32,
        out_buf: *mut u8,
        out_cap: u32,
        out_len: *mut u32,
    ) -> i32;
    pub fn bm_driver_mcp_schema_json(
        out_buf: *mut u8,
        out_cap: u32,
        out_len: *mut u32,
    ) -> i32;
}

#[cfg(target_pointer_width = "64")]
const _: () = {
    assert!(core::mem::size_of::<BmFrameView>() == 56);
    assert!(core::mem::align_of::<BmFrameView>() == 8);
    assert!(core::mem::offset_of!(BmFrameView, pixels_bgra) == 0);
    assert!(core::mem::offset_of!(BmFrameView, width) == 8);
    assert!(core::mem::offset_of!(BmFrameView, height) == 12);
    assert!(core::mem::offset_of!(BmFrameView, stride_bytes) == 16);
    assert!(core::mem::offset_of!(BmFrameView, mtl_texture_ptr) == 24);
    assert!(core::mem::offset_of!(BmFrameView, iosurface_id) == 32);
    assert!(core::mem::offset_of!(BmFrameView, dirty) == 36);
    assert!(core::mem::offset_of!(BmFrameView, gpu_us) == 40);
    assert!(core::mem::offset_of!(BmFrameView, heap_allocs) == 48);

    assert!(core::mem::size_of::<BmIOSurfaceInfo>() == 32);
    assert!(core::mem::align_of::<BmIOSurfaceInfo>() == 8);
    assert!(core::mem::offset_of!(BmIOSurfaceInfo, iosurface_id) == 0);
    assert!(core::mem::offset_of!(BmIOSurfaceInfo, iosurface_bytes_per_row) == 4);
    assert!(core::mem::offset_of!(BmIOSurfaceInfo, mtl_texture_ptr) == 8);
    assert!(core::mem::offset_of!(BmIOSurfaceInfo, width) == 16);
    assert!(core::mem::offset_of!(BmIOSurfaceInfo, height) == 20);
    assert!(core::mem::offset_of!(BmIOSurfaceInfo, skip_readback) == 24);

    assert!(core::mem::size_of::<BmSignalEvent>() == 24);
    assert!(core::mem::align_of::<BmSignalEvent>() == 8);
    assert!(core::mem::offset_of!(BmSignalEvent, signal_id) == 0);
    assert!(core::mem::offset_of!(BmSignalEvent, source) == 4);
    assert!(core::mem::offset_of!(BmSignalEvent, value) == 8);
    assert!(core::mem::offset_of!(BmSignalEvent, epoch) == 16);
};

/// Safe RAII wrapper around a `bm_cabi` GPU widget surface handle.
pub struct BmSurface {
    handle: u64,
}

impl BmSurface {
    pub fn create(widget_kind: u32, width: u32, height: u32, scale: f32) -> Option<Self> {
        let handle = unsafe { bm_surface_create(widget_kind, width, height, scale) };
        if handle == 0 {
            None
        } else {
            Some(Self { handle })
        }
    }

    pub fn raw_handle(&self) -> u64 {
        self.handle
    }

    pub fn resize(&mut self, width: u32, height: u32, scale: f32) -> Result<(), i32> {
        let rc = unsafe { bm_surface_resize(self.handle, width, height, scale) };
        if rc == BM_OK { Ok(()) } else { Err(rc) }
    }

    pub fn pointer(&mut self, kind: u32, x: f32, y: f32, mods: u32) -> Result<(), i32> {
        let rc = unsafe { bm_surface_pointer(self.handle, kind, x, y, mods) };
        if rc == BM_OK { Ok(()) } else { Err(rc) }
    }

    pub fn scroll(&mut self, dx: f32, dy: f32) -> Result<(), i32> {
        let rc = unsafe { bm_surface_scroll(self.handle, dx, dy) };
        if rc == BM_OK { Ok(()) } else { Err(rc) }
    }

    pub fn key(&mut self, keycode: u32, mods: u32) -> Result<(), i32> {
        let rc = unsafe { bm_surface_key(self.handle, keycode, mods) };
        if rc == BM_OK { Ok(()) } else { Err(rc) }
    }

    pub fn set_theme(&mut self, theme_id: u32) -> Result<(), i32> {
        let rc = unsafe { bm_surface_set_theme(self.handle, theme_id) };
        if rc == BM_OK { Ok(()) } else { Err(rc) }
    }

    pub fn set_skip_readback(&mut self, skip: bool) -> Result<(), i32> {
        let rc = unsafe { bm_surface_set_skip_readback(self.handle, u32::from(skip)) };
        if rc == BM_OK { Ok(()) } else { Err(rc) }
    }

    pub fn iosurface_info(&self) -> Result<BmIOSurfaceInfo, i32> {
        let mut info = BmIOSurfaceInfo::default();
        let rc = unsafe { bm_surface_iosurface_info(self.handle, &mut info) };
        if rc == BM_OK { Ok(info) } else { Err(rc) }
    }

    pub fn mtl_texture_ptr(&self) -> Result<*const c_void, i32> {
        let mut ptr: *const c_void = core::ptr::null();
        let rc = unsafe { bm_surface_get_mtl_texture(self.handle, &mut ptr) };
        if rc == BM_OK { Ok(ptr) } else { Err(rc) }
    }

    pub fn iosurface_ref(&self) -> Result<*const c_void, i32> {
        let mut ptr: *const c_void = core::ptr::null();
        let rc = unsafe { bm_surface_get_iosurface_ref(self.handle, &mut ptr) };
        if rc == BM_OK { Ok(ptr) } else { Err(rc) }
    }

    pub fn sync_signal(&mut self, signal_id: u32, value: i64) -> Result<(), i32> {
        let rc = unsafe { bm_surface_sync_signal(self.handle, signal_id, value) };
        if rc == BM_OK { Ok(()) } else { Err(rc) }
    }

    pub fn get_signal(&self, signal_id: u32) -> Result<i64, i32> {
        let mut val: i64 = 0;
        let rc = unsafe { bm_surface_get_signal(self.handle, signal_id, &mut val) };
        if rc == BM_OK { Ok(val) } else { Err(rc) }
    }

    pub fn poll_signal_events(&mut self, out: &mut [BmSignalEvent]) -> Result<usize, i32> {
        let mut count: u32 = 0;
        let max_n = u32::try_from(out.len()).unwrap_or(u32::MAX);
        let rc = unsafe {
            bm_surface_poll_signal_events(self.handle, out.as_mut_ptr(), max_n, &mut count)
        };
        if rc == BM_OK { Ok(count as usize) } else { Err(rc) }
    }

    pub fn step_and_render(&mut self, dt_ms: f32) -> Result<BmFrameView, i32> {
        let mut frame = BmFrameView::default();
        let rc = unsafe { bm_surface_step_and_render(self.handle, dt_ms, &mut frame) };
        if rc == BM_OK { Ok(frame) } else { Err(rc) }
    }
}

impl Drop for BmSurface {
    fn drop(&mut self) {
        if self.handle != 0 {
            let _ = unsafe { bm_surface_destroy(self.handle) };
            self.handle = 0;
        }
    }
}
