//! GPUI `Render` view hosting a live `BloodSurface`.
//!
//! The portable GPUI 0.2 presenter uploads a BGRA image. Hosts with direct
//! Metal support can instead use `BloodSurface::render_iosurface_only` and
//! bind the IOSurface-backed texture, avoiding CPU readback.

use std::sync::Arc;
use std::time::Instant;

use gpui::{
    canvas, div, Bounds, Context, FocusHandle, InteractiveElement, IntoElement, KeyDownEvent,
    MouseButton, MouseDownEvent, MouseMoveEvent, MouseUpEvent, ParentElement, Pixels, Point,
    Render, RenderImage, ScrollDelta, ScrollWheelEvent, Styled, Window,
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

pub fn gpui_keycode(key: &str) -> Option<u32> {
    match key {
        "space" => Some(u32::from(b' ')),
        _ if key.len() == 1 => Some(u32::from(key.as_bytes()[0])),
        _ => None,
    }
}

fn local_point(point: Point<Pixels>, origin: Point<Pixels>) -> (f32, f32) {
    ((point.x - origin.x).into(), (point.y - origin.y).into())
}

pub struct BloodMagicView {
    surface: BloodSurface,
    viewport: HostViewport,
    last_telemetry: Option<FrameTelemetry>,
    needs_redraw: bool,
    cached_image: Option<Arc<RenderImage>>,
    last_tick: Instant,
    focus_handle: FocusHandle,
    origin: Point<Pixels>,
    pointer_down: bool,
    activation: Option<gpui::Subscription>,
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
        cx.on_release(|view, cx| {
            if let Some(image) = view.cached_image.take() {
                cx.drop_image(image, None);
            }
        })
        .detach();
        Ok(Self {
            surface,
            viewport,
            last_telemetry: None,
            needs_redraw: true,
            cached_image: None,
            last_tick: Instant::now(),
            focus_handle: cx.focus_handle(),
            origin: Point::default(),
            pointer_down: false,
            activation: None,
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
            // RenderImage expects BGRA. Strip any Metal row padding without
            // reordering red and blue as we do for PNG export.
            if snap.pixels_bgra().is_empty() {
                return None;
            }
            let bgra = snap.to_bgra_tight_vec();
            let buf = RgbaImage::from_raw(snap.width(), snap.height(), bgra)?;
            Some(Arc::new(RenderImage::new(smallvec![Frame::new(buf)])))
        })?;
        if let Some(new_img) = maybe_img {
            self.cached_image = Some(new_img);
        }
        Ok(self.cached_image.clone())
    }

    // GPUI supplies the final child bounds in prepaint. Measure the surface
    // here so the first frame after layout already fits its pane.
    fn prepare_image(
        &mut self,
        bounds: Bounds<Pixels>,
        window: &mut Window,
    ) -> Option<Arc<RenderImage>> {
        self.origin = bounds.origin;
        let width: f32 = bounds.size.width.into();
        let height: f32 = bounds.size.height.into();
        if width < 1.0 || height < 1.0 {
            return None;
        }
        self.sync_viewport(width, height, window.scale_factor()).ok()?;
        let now = Instant::now();
        let active = window.is_window_active();
        let dt_ms = if active {
            now.saturating_duration_since(self.last_tick).as_secs_f32() * 1000.0
        } else {
            0.0
        };
        self.last_tick = now;

        let previous = self.cached_image.clone();
        let image = self.step_image(dt_ms).ok().flatten()?;
        if let Some(old) = previous {
            if !Arc::ptr_eq(&old, &image) {
                // A RenderImage has a fresh atlas key for every new frame.
                let _ = window.drop_image(old);
            }
        }
        // A paused surface returns a clean frame. Input or activation will
        // restart the loop, so an idle window doesn't keep uploading images.
        if active && self.last_telemetry.is_some_and(|frame| frame.dirty) {
            window.request_animation_frame();
        }
        Some(image)
    }

    fn pointer(&mut self, kind: PointerKind, position: Point<Pixels>, modifiers: gpui::Modifiers) {
        let (x, y) = local_point(position, self.origin);
        let _ = self.dispatch_logical_pointer(kind, x, y, gpui_modifiers(modifiers));
    }

    fn on_mouse_move(&mut self, ev: &MouseMoveEvent, _w: &mut Window, cx: &mut Context<Self>) {
        self.pointer(PointerKind::Move, ev.position, ev.modifiers);
        cx.notify();
    }

    fn on_mouse_down(&mut self, ev: &MouseDownEvent, _w: &mut Window, cx: &mut Context<Self>) {
        self.pointer_down = true;
        self.pointer(PointerKind::Down, ev.position, ev.modifiers);
        cx.notify();
    }

    fn on_mouse_up(&mut self, ev: &MouseUpEvent, _w: &mut Window, cx: &mut Context<Self>) {
        if self.pointer_down {
            self.pointer_down = false;
            self.pointer(PointerKind::Up, ev.position, ev.modifiers);
            cx.notify();
        }
    }

    fn on_scroll(&mut self, ev: &ScrollWheelEvent, _w: &mut Window, cx: &mut Context<Self>) {
        let (dx, dy) = match ev.delta {
            ScrollDelta::Pixels(p) => (f32::from(p.x), f32::from(p.y)),
            ScrollDelta::Lines(l) => (l.x * 24.0, l.y * 24.0),
        };
        self.pointer(PointerKind::Move, ev.position, ev.modifiers);
        let _ = self.dispatch_scroll(dx, dy);
        cx.notify();
    }

    fn on_key_down(&mut self, ev: &KeyDownEvent, _w: &mut Window, cx: &mut Context<Self>) {
        if let Some(code) = gpui_keycode(&ev.keystroke.key) {
            if !ev.is_held {
                let _ = self.dispatch_key(code, gpui_modifiers(ev.keystroke.modifiers));
                cx.notify();
            }
        }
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

impl gpui::Focusable for BloodMagicView {
    fn focus_handle(&self, _cx: &gpui::App) -> FocusHandle {
        self.focus_handle.clone()
    }
}

impl Render for BloodMagicView {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        if self.activation.is_none() {
            self.activation = Some(cx.observe_window_activation(window, |view, _, cx| {
                view.last_tick = Instant::now();
                cx.notify();
            }));
        }
        let view = cx.entity();
        div()
            .size_full()
            .track_focus(&self.focus_handle)
            .on_mouse_move(cx.listener(Self::on_mouse_move))
            .on_mouse_down(MouseButton::Left, cx.listener(Self::on_mouse_down))
            .on_mouse_up(MouseButton::Left, cx.listener(Self::on_mouse_up))
            .on_mouse_up_out(MouseButton::Left, cx.listener(Self::on_mouse_up))
            .on_scroll_wheel(cx.listener(Self::on_scroll))
            .on_key_down(cx.listener(Self::on_key_down))
            .child(
                canvas(
                    move |bounds, window, cx| {
                        view.update(cx, |view, _| view.prepare_image(bounds, window))
                    },
                    |bounds, image, window, _| {
                        if let Some(image) = image {
                            let _ = window.paint_image(bounds, Default::default(), image, 0, false);
                        }
                    },
                )
                .size_full(),
            )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use gpui::{point, px};

    #[test]
    fn pointer_is_local_before_retina_scaling() {
        let origin = point(px(16.0), px(86.0));
        let (x, y) = local_point(point(px(120.5), px(130.0)), origin);
        let viewport = HostViewport::new(600.0, 320.0, 2.0).unwrap();
        assert_eq!(viewport.scale_point(x, y), (209.0, 88.0));
        assert_eq!(local_point(origin, origin), (0.0, 0.0));
    }

    #[test]
    fn named_keys_do_not_fire_letter_shortcuts() {
        assert_eq!(gpui_keycode("space"), Some(32));
        assert_eq!(gpui_keycode("t"), Some(116));
        assert_eq!(gpui_keycode("right"), None);
        assert_eq!(gpui_keycode("tab"), None);
        assert_eq!(gpui_keycode(""), None);
    }
}
