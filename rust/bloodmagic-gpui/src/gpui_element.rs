//! GPUI `Render` view hosting a live `BloodSurface`.
//!
//! ## Zero-Copy `IOSurfaceRef` Fast Path
//! Each rendered `FrameSnapshot` exposes both `iosurface_id()` (Mach/global IOSurface ID)
//! and `mtl_texture_ptr()` (`id<MTLTexture>` backed by the same `IOSurfaceRef`).
//! Today `BloodMagicView` presents via `gpui::img(RenderImage)` for portability across
//! GPUI versions; hosts with direct Metal/IOSurface surface hooks can bind
//! `IOSurfaceLookup(snapshot.iosurface_id())` directly to GPUI's `Surface` / Metal
//! compositor with zero CPU readback and zero BGRA->RGBA swizzle.

use std::sync::Arc;
use std::time::Instant;

use gpui::{
    div, img, Context, FocusHandle, InteractiveElement, IntoElement, KeyDownEvent, MouseDownEvent,
    MouseMoveEvent, MouseUpEvent, ParentElement, Render, RenderImage, ScrollDelta,
    ScrollWheelEvent, Styled, Window,
};
use image::{Frame, RgbaImage};
use smallvec::smallvec;

use crate::host::{FrameTelemetry, HostViewport, SurfaceHost};
use crate::surface::{BloodSurface, BmError, Modifiers, PointerKind, WidgetKind};

pub fn gpui_modifiers(mods: gpui::Modifiers) -> Modifiers {
    let mut out = Modifiers::NONE;
    if mods.shift {
        out |= Modifiers::SHIFT;
    }
    if mods.control {
        out |= Modifiers::CTRL;
    }
    if mods.alt {
        out |= Modifiers::ALT;
    }
    if mods.platform || mods.function {
        out |= Modifiers::META;
    }
    out
}

pub struct BloodMagicView {
    surface: BloodSurface,
    viewport: HostViewport,
    last_telemetry: Option<FrameTelemetry>,
    needs_redraw: bool,
    cached_image: Option<Arc<RenderImage>>,
    last_tick: Instant,
    focus_handle: FocusHandle,
}

impl BloodMagicView {
    pub fn new(
        kind: WidgetKind,
        logical_width: f32,
        logical_height: f32,
        scale_factor: f32,
        cx: &mut Context<Self>,
    ) -> Result<Self, BmError> {
        let viewport = HostViewport::new(logical_width, logical_height, scale_factor)?;
        let (pw, ph) = viewport.physical_size();
        let surface = BloodSurface::new(kind, pw, ph, viewport.scale_factor)?;
        Ok(Self {
            surface,
            viewport,
            last_telemetry: None,
            needs_redraw: true,
            cached_image: None,
            last_tick: Instant::now(),
            focus_handle: cx.focus_handle(),
        })
    }

    pub fn step_image(&mut self, dt_ms: f32) -> Result<Option<Arc<RenderImage>>, BmError> {
        let need_rebuild = self.cached_image.is_none() || self.needs_redraw || dt_ms > 0.0;
        if !need_rebuild {
            return Ok(self.cached_image.clone());
        }
        let has_cached = self.cached_image.is_some();
        let maybe_img = self.render_frame(dt_ms, |snap| {
            if !snap.dirty() && has_cached {
                return None;
            }
            let rgba = snap.to_rgba_vec();
            let buf = RgbaImage::from_raw(snap.width(), snap.height(), rgba)?;
            Some(Arc::new(RenderImage::new(smallvec![Frame::new(buf)])))
        })?;
        if let Some(new_img) = maybe_img {
            self.cached_image = Some(new_img);
        }
        Ok(self.cached_image.clone())
    }

    fn on_mouse_move(&mut self, ev: &MouseMoveEvent, _w: &mut Window, cx: &mut Context<Self>) {
        let x: f32 = ev.position.x.into();
        let y: f32 = ev.position.y.into();
        let _ = self.dispatch_logical_pointer(
            PointerKind::Move,
            x,
            y,
            gpui_modifiers(ev.modifiers),
        );
        cx.notify();
    }

    fn on_mouse_down(&mut self, ev: &MouseDownEvent, _w: &mut Window, cx: &mut Context<Self>) {
        let x: f32 = ev.position.x.into();
        let y: f32 = ev.position.y.into();
        let _ = self.dispatch_logical_pointer(
            PointerKind::Down,
            x,
            y,
            gpui_modifiers(ev.modifiers),
        );
        cx.notify();
    }

    fn on_mouse_up(&mut self, ev: &MouseUpEvent, _w: &mut Window, cx: &mut Context<Self>) {
        let x: f32 = ev.position.x.into();
        let y: f32 = ev.position.y.into();
        let _ = self.dispatch_logical_pointer(
            PointerKind::Up,
            x,
            y,
            gpui_modifiers(ev.modifiers),
        );
        cx.notify();
    }

    fn on_scroll(&mut self, ev: &ScrollWheelEvent, _w: &mut Window, cx: &mut Context<Self>) {
        let (dx, dy) = match ev.delta {
            ScrollDelta::Pixels(p) => (f32::from(p.x), f32::from(p.y)),
            ScrollDelta::Lines(l) => (l.x * 24.0, l.y * 24.0),
        };
        let _ = self.dispatch_scroll(dx, dy);
        cx.notify();
    }

    fn on_key_down(&mut self, ev: &KeyDownEvent, _w: &mut Window, cx: &mut Context<Self>) {
        let code = ev
            .keystroke
            .key
            .bytes()
            .next()
            .map(u32::from)
            .unwrap_or(0);
        let _ = self.dispatch_key(code, gpui_modifiers(ev.keystroke.modifiers));
        cx.notify();
    }
}

impl SurfaceHost for BloodMagicView {
    fn surface(&self) -> &BloodSurface {
        &self.surface
    }

    fn surface_mut(&mut self) -> &mut BloodSurface {
        &mut self.surface
    }

    fn viewport(&self) -> HostViewport {
        self.viewport
    }

    fn set_viewport_state(&mut self, viewport: HostViewport) {
        self.viewport = viewport;
    }

    fn last_telemetry(&self) -> Option<FrameTelemetry> {
        self.last_telemetry
    }

    fn set_last_telemetry(&mut self, telemetry: FrameTelemetry) {
        self.last_telemetry = Some(telemetry);
    }

    fn needs_redraw(&self) -> bool {
        self.needs_redraw
    }

    fn set_needs_redraw(&mut self, dirty: bool) {
        self.needs_redraw = dirty;
    }
}

impl Render for BloodMagicView {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let now = Instant::now();
        let dt_ms = now
            .saturating_duration_since(self.last_tick)
            .as_secs_f32()
            * 1000.0;
        self.last_tick = now;

        let scale = window.scale_factor();
        let bounds = window.viewport_size();
        let lw: f32 = bounds.width.into();
        let lh: f32 = bounds.height.into();
        if lw > 1.0 && lh > 1.0 {
            let _ = self.sync_viewport(lw, lh, scale);
        }

        let rendered = self.step_image(dt_ms).ok().flatten();
        let mut root = div()
            .size_full()
            .track_focus(&self.focus_handle)
            .on_mouse_move(cx.listener(Self::on_mouse_move))
            .on_mouse_down(gpui::MouseButton::Left, cx.listener(Self::on_mouse_down))
            .on_mouse_up(gpui::MouseButton::Left, cx.listener(Self::on_mouse_up))
            .on_scroll_wheel(cx.listener(Self::on_scroll))
            .on_key_down(cx.listener(Self::on_key_down));

        if let Some(frame_img) = rendered {
            root = root.child(img(frame_img).size_full());
        }
        root
    }
}
