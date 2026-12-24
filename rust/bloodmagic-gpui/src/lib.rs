pub mod host;
pub mod surface;
pub mod sys;

#[cfg(feature = "gpui")]
pub mod gpui_element;

pub use host::{FrameTelemetry, HeadlessHost, HostViewport, SurfaceHost};
pub use surface::{
    abi_version, driver_mcp_schema_json, BloodSurface, BmError, FrameSnapshot, IOSurfaceFrame,
    IOSurfaceInfo, Modifiers, PointerKind, SignalBinding, SignalEvent, SignalId, SignalSource,
    ThemeId, WidgetKind,
};

#[cfg(feature = "gpui")]
pub use gpui_element::BloodMagicView;

#[cfg(test)]
mod tests {
    use super::*;
    use core::mem::{align_of, offset_of, size_of};
    use std::thread;

    fn bgra_luma_variance(bgra: &[u8], width: u32, height: u32, stride: u32) -> f64 {
        let mut sum = 0.0f64;
        let mut sum_sq = 0.0f64;
        let mut count = 0u64;
        let stride = stride as usize;
        for y in (0..height as usize).step_by(2) {
            let row = &bgra[y * stride..y * stride + (width as usize) * 4];
            for px in row.chunks(4).step_by(2) {
                let luma = 0.114 * f64::from(px[0])
                    + 0.587 * f64::from(px[1])
                    + 0.299 * f64::from(px[2]);
                sum += luma;
                sum_sq += luma * luma;
                count += 1;
            }
        }
        let n = count as f64;
        let mean = sum / n;
        (sum_sq / n - mean * mean).max(0.0)
    }

    fn fnv1a_sample(bytes: &[u8]) -> u64 {
        let mut h = 0xcbf2_9ce4_8422_2325u64;
        for &b in bytes.iter().step_by(17) {
            h ^= u64::from(b);
            h = h.wrapping_mul(0x0000_0100_0000_01b3);
        }
        h
    }

    #[test]
    fn abi_version_matches_header() {
        assert_eq!(abi_version(), sys::BM_ABI_VERSION);
    }

    #[test]
    fn ffi_frame_view_layout_parity() {
        assert_eq!(size_of::<sys::BmFrameView>(), 56);
        assert_eq!(align_of::<sys::BmFrameView>(), 8);
        assert_eq!(offset_of!(sys::BmFrameView, pixels_bgra), 0);
        assert_eq!(offset_of!(sys::BmFrameView, width), 8);
        assert_eq!(offset_of!(sys::BmFrameView, height), 12);
        assert_eq!(offset_of!(sys::BmFrameView, stride_bytes), 16);
        assert_eq!(offset_of!(sys::BmFrameView, mtl_texture_ptr), 24);
        assert_eq!(offset_of!(sys::BmFrameView, iosurface_id), 32);
        assert_eq!(offset_of!(sys::BmFrameView, dirty), 36);
        assert_eq!(offset_of!(sys::BmFrameView, gpu_us), 40);
        assert_eq!(offset_of!(sys::BmFrameView, heap_allocs), 48);
    }

    #[test]
    fn ffi_iosurface_info_layout_parity() {
        assert_eq!(size_of::<sys::BmIOSurfaceInfo>(), 32);
        assert_eq!(align_of::<sys::BmIOSurfaceInfo>(), 8);
        assert_eq!(offset_of!(sys::BmIOSurfaceInfo, iosurface_id), 0);
        assert_eq!(offset_of!(sys::BmIOSurfaceInfo, iosurface_bytes_per_row), 4);
        assert_eq!(offset_of!(sys::BmIOSurfaceInfo, mtl_texture_ptr), 8);
        assert_eq!(offset_of!(sys::BmIOSurfaceInfo, width), 16);
        assert_eq!(offset_of!(sys::BmIOSurfaceInfo, height), 20);
        assert_eq!(offset_of!(sys::BmIOSurfaceInfo, skip_readback), 24);
    }

    #[test]
    fn ffi_signal_event_layout_parity() {
        assert_eq!(size_of::<sys::BmSignalEvent>(), 24);
        assert_eq!(align_of::<sys::BmSignalEvent>(), 8);
        assert_eq!(offset_of!(sys::BmSignalEvent, signal_id), 0);
        assert_eq!(offset_of!(sys::BmSignalEvent, source), 4);
        assert_eq!(offset_of!(sys::BmSignalEvent, value), 8);
        assert_eq!(offset_of!(sys::BmSignalEvent, epoch), 16);
    }

    #[test]
    fn zero_copy_handles_exported_for_all_widgets() {
        for kind in WidgetKind::ALL {
            let surface = BloodSurface::new(kind, 240, 135, 1.0).expect("create");
            let info = surface.iosurface_info().expect("info");
            let tex = surface.mtl_texture_ptr().expect("mtl_texture_ptr");
            let io_ref = surface.iosurface_ref().expect("iosurface_ref");
            assert_eq!(tex, info.mtl_texture_ptr);
            assert!(!tex.is_null());
            assert!(!io_ref.is_null());
            assert!(surface.zero_copy_active().expect("zero_copy_active"));
        }
    }

    #[test]
    fn bidirectional_signal_bridge_and_derived_summary() {
        let mut s = BloodSurface::new(WidgetKind::Charts, 320, 180, 1.0).expect("create");
        let mut binding = SignalBinding::from_surface(&s).expect("binding");
        assert_eq!(binding.value(SignalId::ThemeId), 3);
        assert_eq!(s.theme(), ThemeId::Industrial);
        assert_eq!(binding.value(SignalId::ParamScalar), 100);
        assert_eq!(binding.value(SignalId::DirtyEpoch), 0);
        assert_eq!(binding.value(SignalId::SelectedIndex), 0);
        assert_eq!(binding.value(SignalId::DerivedSummary), 3100);

        assert_eq!(
            s.set_signal(SignalId::DerivedSummary, 999),
            Err(BmError::InvalidArg)
        );

        binding.push_host(&mut s, SignalId::ThemeId, 2).expect("theme");
        assert_eq!(s.theme(), ThemeId::HighContrast);
        binding
            .push_host(&mut s, SignalId::ParamScalar, 180)
            .expect("param");
        binding
            .push_host(&mut s, SignalId::SelectedIndex, 4)
            .expect("sel");
        assert_eq!(binding.value(SignalId::DerivedSummary), 2184);

        let host_events = binding.pull_events(&mut s).expect("pull host events");
        assert!(host_events
            .iter()
            .any(|e| e.signal_id == SignalId::ThemeId && e.source == SignalSource::Host));
        assert!(host_events
            .iter()
            .any(|e| e.signal_id == SignalId::DerivedSummary && e.source == SignalSource::Derived));

        // Same-value write is a glitch-free no-op.
        binding.push_host(&mut s, SignalId::ParamScalar, 180).expect("noop");
        assert!(binding.pull_events(&mut s).expect("empty").is_empty());

        // Blood/surface interactions emit Blood + Derived events back to host.
        s.key(b't' as u32, Modifiers::NONE).expect("cycle theme key");
        s.pointer(PointerKind::Down, 192.0, 64.0, Modifiers::NONE)
            .expect("pointer down");
        let _ = s.step_and_render(16.67).expect("render");
        let blood_events = binding.pull_events(&mut s).expect("pull blood events");
        assert!(blood_events
            .iter()
            .any(|e| e.signal_id == SignalId::ThemeId && e.source == SignalSource::Blood && e.value == 3));
        assert!(blood_events
            .iter()
            .any(|e| e.signal_id == SignalId::SelectedIndex && e.source == SignalSource::Blood && e.value == 3));
        assert!(blood_events
            .iter()
            .any(|e| e.signal_id == SignalId::DirtyEpoch && e.source == SignalSource::Blood && e.value == 1));
        assert_eq!(binding.value(SignalId::DerivedSummary), 3184);
        assert_eq!(s.theme(), ThemeId::Industrial);
    }

    #[test]
    fn iosurface_zero_copy_info_and_skip_readback() {
        for kind in WidgetKind::ALL {
            let mut surface = BloodSurface::new(kind, 320, 180, 1.0).expect("create");
            let info0 = surface.iosurface_info().expect("iosurface_info");
            assert_ne!(info0.iosurface_id, 0);
            assert!(info0.iosurface_bytes_per_row >= 320 * 4);
            assert!(!info0.mtl_texture_ptr.is_null());
            assert!(!info0.skip_readback);

            let io_frame = surface.render_iosurface_only(16.67).expect("iosurface only");
            assert_eq!(io_frame.iosurface_id, info0.iosurface_id);
            assert_eq!(io_frame.iosurface_bytes_per_row, info0.iosurface_bytes_per_row);
            assert_eq!(io_frame.mtl_texture_ptr, info0.mtl_texture_ptr);
            assert!(io_frame.gpu_us > 0);
            assert!(!surface.skip_cpu_readback());

            surface.set_skip_cpu_readback(true).expect("enable skip_readback");
            assert!(surface.iosurface_info().expect("info").skip_readback);
            let snap = surface.step_and_render(16.67).expect("skip render");
            assert!(snap.skip_readback());
            assert!(snap.pixels_bgra().is_empty());
        assert!(snap.to_bgra_tight_vec().is_empty());
        assert!(snap.to_rgba_vec().is_empty());
            assert_ne!(snap.iosurface_id(), 0);
            assert!(!snap.mtl_texture_ptr().is_null());
            assert_eq!(snap.heap_allocs(), 0);
        }
    }

    #[test]
    fn all_ten_widgets_raii_create_render_destroy() {
        assert_eq!(WidgetKind::ALL.len(), 10);
        for kind in WidgetKind::ALL {
            let mut surface = BloodSurface::new(kind, 320, 180, 2.0)
                .unwrap_or_else(|e| panic!("failed to create {}: {e}", kind.name()));
            assert_eq!(surface.kind(), kind);
            assert_ne!(surface.raw_handle(), 0);

            let snap = surface.step_and_render(16.67).expect("step_and_render");
            assert_eq!(snap.width(), 320);
            assert_eq!(snap.height(), 180);
            assert!(snap.stride_bytes() >= 320 * 4);
            assert!(snap.dirty());
            assert!(!snap.mtl_texture_ptr().is_null());
            assert_ne!(snap.iosurface_id(), 0);
            assert!(snap.gpu_us() > 0);
            assert_eq!(
                snap.pixels_bgra().len(),
                (snap.stride_bytes() as usize) * (snap.height() as usize)
            );
            let var = bgra_luma_variance(
                snap.pixels_bgra(),
                snap.width(),
                snap.height(),
                snap.stride_bytes(),
            );
            assert!(
                var.sqrt() > 2.0,
                "{} rendered blank frame (luma stddev={})",
                kind.name(),
                var.sqrt()
            );
        }
    }

    #[test]
    fn steady_state_zero_heap_allocs_all_widgets() {
        for kind in WidgetKind::ALL {
            let mut surface = BloodSurface::new(kind, 320, 180, 1.0).expect("create");
            let _ = surface.step_and_render(16.67).expect("warmup");
            for _ in 0..15 {
                let snap = surface.step_and_render(16.67).expect("steady frame");
                assert_eq!(
                    snap.heap_allocs(),
                    0,
                    "{} allocated on steady-state frame",
                    kind.name()
                );
            }
        }
    }

    #[test]
    fn live_resize_480x270_at_2x() {
        let mut surface = BloodSurface::new(WidgetKind::Charts, 320, 180, 1.0).expect("create");
        let first = surface.step_and_render(16.67).expect("initial frame");
        assert_eq!((first.width(), first.height()), (320, 180));

        surface.resize(480, 270, 2.0).expect("resize");
        assert_eq!((surface.width(), surface.height()), (480, 270));
        assert!((surface.scale() - 2.0).abs() < 1e-6);

        let snap = surface.step_and_render(16.67).expect("post-resize frame");
        assert_eq!((snap.width(), snap.height()), (480, 270));
        assert!(snap.stride_bytes() >= 480 * 4);
        assert!(snap.dirty());
        let rgba = snap.to_rgba_vec();
        assert_eq!(rgba.len(), 480 * 270 * 4);
        let var = bgra_luma_variance(
            snap.pixels_bgra(),
            snap.width(),
            snap.height(),
            snap.stride_bytes(),
        );
        assert!(var > 1.0, "post-resize frame should be non-blank");
    }
    #[test]
    fn industrial_and_classic_theme_round_trip_all_widgets() {
        for kind in WidgetKind::ALL {
            let mut s = BloodSurface::new(kind, 512, 320, 1.0).expect("create");
            let industrial = fnv1a_sample(s.step_and_render(0.0).expect("industrial").pixels_bgra());
            for theme in [ThemeId::Obsidian, ThemeId::PaperLight, ThemeId::HighContrast] {
                s.set_theme(theme).expect("select legacy theme");
                let frame = s.step_and_render(0.0).expect("classic render");
                assert_ne!(industrial, fnv1a_sample(frame.pixels_bgra()), "{kind:?} {theme:?}");
                assert_eq!(s.get_signal(SignalId::ThemeId).unwrap(), i64::from(theme.as_raw()));
            }
            s.key(b't'.into(), Modifiers::NONE).expect("cycle to industrial");
            assert_eq!(s.theme(), ThemeId::Industrial);
            let restored = s.step_and_render(0.0).expect("restore");
            assert_eq!(industrial, fnv1a_sample(restored.pixels_bgra()), "{kind:?}");
        }
    }

    #[test]
    fn graph_drag_tracks_the_selected_node_across_zoom_and_reset() {
        for dpr in [1, 2] {
            let scale = dpr as f32;
            let mut s = BloodSurface::new(WidgetKind::NodeGraph, 588 * dpr, 288 * dpr, scale)
                .expect("graph");
            let start = fnv1a_sample(s.step_and_render(0.0).unwrap().pixels_bgra());
            // The FFT panel initially occupies [226, 362) x [20, 122).
            let send = |s: &mut BloodSurface, kind, x, y| {
                s.pointer(kind, x * scale, y * scale, Modifiers::NONE).unwrap();
            };
            send(&mut s, PointerKind::Down, 338.0, 50.0);
            assert_eq!(s.get_signal(SignalId::SelectedIndex).unwrap(), 1);
            send(&mut s, PointerKind::Move, 350.0, 68.0);
            send(&mut s, PointerKind::Up, 380.0, 82.0);
            let moved = s.step_and_render(0.0).unwrap();
            assert_eq!(moved.heap_allocs(), 0);
            assert_ne!(fnv1a_sample(moved.pixels_bgra()), start);

            // Only the displaced panel covers this point. Repeat after
            // changing pixel density and zoom, without moving the node again.
            send(&mut s, PointerKind::Down, 380.0, 82.0);
            assert_eq!(s.get_signal(SignalId::SelectedIndex).unwrap(), 1);
            send(&mut s, PointerKind::Up, 380.0, 82.0);
            let dpr = 3 - dpr;
            let scale = dpr as f32;
            s.resize(588 * dpr, 288 * dpr, scale).unwrap();
            s.scroll(0.0, 25.0 * scale).unwrap();
            s.step_and_render(0.0).unwrap();
            s.pointer(PointerKind::Down, 399.0 * scale, 80.0 * scale, Modifiers::NONE).unwrap();
            assert_eq!(s.get_signal(SignalId::SelectedIndex).unwrap(), 1);
            s.pointer(PointerKind::Up, 399.0 * scale, 80.0 * scale, Modifiers::NONE).unwrap();
            s.key(u32::from(b'r'), Modifiers::NONE).unwrap();
            s.step_and_render(0.0).unwrap();
            s.pointer(PointerKind::Down, 399.0 * scale, 80.0 * scale, Modifiers::NONE).unwrap();
            assert_eq!(s.get_signal(SignalId::SelectedIndex).unwrap(), -1);
        }
    }

    #[test]
    fn pointer_scroll_key_theme_events_update_state() {
        let mut surface = BloodSurface::new(WidgetKind::NodeGraph, 400, 240, 2.0).expect("create");
        let h_industrial = {
            let s = surface.step_and_render(16.67).expect("industrial render");
            fnv1a_sample(s.pixels_bgra())
        };

        surface
            .pointer(PointerKind::Move, 140.0, 96.0, Modifiers::NONE)
            .expect("pointer move");
        surface
            .pointer(PointerKind::Down, 140.0, 96.0, Modifiers::SHIFT)
            .expect("pointer down");
        surface
            .pointer(PointerKind::Move, 220.0, 130.0, Modifiers::SHIFT)
            .expect("pointer drag");
        surface
            .pointer(PointerKind::Up, 220.0, 130.0, Modifiers::NONE)
            .expect("pointer up");
        surface.scroll(12.0, -24.0).expect("scroll");
        surface.key(b' ' as u32, Modifiers::NONE).expect("pause key");
        surface.key(b' ' as u32, Modifiers::NONE).expect("resume key");
        surface.set_theme(ThemeId::PaperLight).expect("paper light");
        assert_eq!(surface.theme(), ThemeId::PaperLight);

        let h_paper = {
            let s = surface.step_and_render(16.67).expect("paper render");
            assert!(s.dirty());
            fnv1a_sample(s.pixels_bgra())
        };
        assert_ne!(
            h_industrial, h_paper,
            "theme + input events must change rendered pixels"
        );

        surface
            .set_theme(ThemeId::HighContrast)
            .expect("high contrast");
        assert_eq!(surface.theme(), ThemeId::HighContrast);
        let h_hc = {
            let s = surface.step_and_render(16.67).expect("hc render");
            fnv1a_sample(s.pixels_bgra())
        };
        assert_ne!(h_paper, h_hc);
    }

    #[test]
    fn invalid_dimensions_and_args_return_errors() {
        assert_eq!(
            BloodSurface::new(WidgetKind::Charts, 0, 180, 1.0).err(),
            Some(BmError::InvalidArg)
        );
        assert_eq!(
            BloodSurface::new(WidgetKind::Charts, 320, 0, 1.0).err(),
            Some(BmError::InvalidArg)
        );
        assert_eq!(
            BloodSurface::new(WidgetKind::Charts, 9000, 180, 1.0).err(),
            Some(BmError::InvalidArg)
        );
        assert_eq!(
            BloodSurface::new(WidgetKind::Charts, 320, 180, 0.0).err(),
            Some(BmError::InvalidArg)
        );
        assert_eq!(
            BloodSurface::new(WidgetKind::Charts, 320, 180, f32::NAN).err(),
            Some(BmError::InvalidArg)
        );
        assert_eq!(
            BloodSurface::new(WidgetKind::Charts, 320, 180, 9.0).err(),
            Some(BmError::InvalidArg)
        );

        let mut surface = BloodSurface::new(WidgetKind::Optics, 240, 160, 1.0).expect("create");
        assert_eq!(surface.resize(0, 160, 1.0), Err(BmError::InvalidArg));
        assert_eq!(
            surface.pointer(PointerKind::Move, f32::NAN, 10.0, Modifiers::NONE),
            Err(BmError::InvalidArg)
        );
        assert_eq!(surface.scroll(f32::INFINITY, 0.0), Err(BmError::InvalidArg));
        assert_eq!(surface.step_and_render(-1.0).err(), Some(BmError::InvalidArg));
        assert_eq!(
            surface.step_and_render(f32::NAN).err(),
            Some(BmError::InvalidArg)
        );
    }

    #[test]
    fn surface_host_coordinate_scaling_and_theme_sync() {
        let mut host = HeadlessHost::new(WidgetKind::Timeline, 240.0, 135.0, 2.0).expect("host");
        assert_eq!((host.surface().width(), host.surface().height()), (480, 270));
        assert!(host.needs_redraw());

        // Same logical viewport & scale is a no-op resize.
        assert!(!host.sync_viewport(240.0, 135.0, 2.0).expect("noop sync"));
        // Different logical viewport triggers resize to physical 640x360.
        assert!(host.sync_viewport(320.0, 180.0, 2.0).expect("resize sync"));
        assert_eq!((host.surface().width(), host.surface().height()), (640, 360));

        assert_eq!(host.viewport().scale_point(50.0, 25.0), (100.0, 50.0));
        host.dispatch_logical_pointer(PointerKind::Move, 50.0, 25.0, Modifiers::ALT)
            .expect("logical pointer");
        host.dispatch_scroll(3.0, -4.0).expect("scroll");
        host.dispatch_key(b'r' as u32, Modifiers::NONE).expect("key");

        assert_eq!(host.sync_gpui_theme(false).expect("light"), ThemeId::PaperLight);
        assert_eq!(host.surface().theme(), ThemeId::PaperLight);
        assert_eq!(host.sync_gpui_theme(true).expect("dark"), ThemeId::Industrial);
        assert_eq!(host.surface().theme(), ThemeId::Industrial);

        let rgba_len = host
            .render_frame(16.67, |snap| snap.to_rgba_vec().len())
            .expect("render");
        assert_eq!(rgba_len, 640 * 360 * 4);
        assert!(!host.needs_redraw());
        let telemetry = host.last_telemetry().expect("telemetry");
        assert_eq!(telemetry.frame_index, 1);
        assert_eq!((telemetry.width, telemetry.height), (640, 360));
        assert_ne!(telemetry.iosurface_id, 0);
    }

    #[test]
    fn sequential_multi_surface_churn_no_slot_leak() {
        // Exceeds the 64-slot C-ABI table to prove Drop frees handles deterministically.
        for i in 0..72u32 {
            let kind = WidgetKind::ALL[(i as usize) % WidgetKind::ALL.len()];
            let mut s = BloodSurface::new(kind, 160, 90, 1.0)
                .unwrap_or_else(|e| panic!("churn iter {i} ({}) failed: {e}", kind.name()));
            let snap = s.step_and_render(16.67).expect("churn render");
            assert_eq!((snap.width(), snap.height()), (160, 90));
        }
    }

    #[test]
    fn concurrent_multi_surface_rendering() {
        let handles: Vec<_> = WidgetKind::ALL
            .into_iter()
            .map(|kind| {
                thread::spawn(move || {
                    let mut s = BloodSurface::new(kind, 240, 135, 1.0).expect("thread create");
                    for _ in 0..5 {
                        let snap = s.step_and_render(16.67).expect("thread render");
                        assert_eq!((snap.width(), snap.height()), (240, 135));
                        assert!(!snap.mtl_texture_ptr().is_null());
                    }
                })
            })
            .collect();
        for h in handles {
            h.join().expect("worker thread panicked");
        }
    }

    #[test]
    fn modifiers_bitflags_operations() {
        let m = Modifiers::SHIFT | Modifiers::META;
        assert!(!m.is_empty());
        assert!(m.contains(Modifiers::SHIFT));
        assert!(m.contains(Modifiers::META));
        assert!(!m.contains(Modifiers::CTRL));
        assert_eq!(m.bits(), sys::BM_MOD_SHIFT | sys::BM_MOD_META);
        assert_eq!(Modifiers::from_bits_truncate(0xFFFF).bits(), 0x0F);
        assert_eq!((m & Modifiers::SHIFT), Modifiers::SHIFT);
    }

    #[test]
    fn to_rgba_vec_swizzles_bgra_accurately() {
        let mut s = BloodSurface::new(WidgetKind::Dock, 200, 120, 1.0).expect("create");
        let snap = s.step_and_render(16.67).expect("render");
        let bgra = snap.pixels_bgra();
        let rgba = snap.to_rgba_vec();
        let stride = snap.stride_bytes() as usize;
        for &(x, y) in &[(0usize, 0usize), (99, 60), (199, 119)] {
            let b_off = y * stride + x * 4;
            let r_off = (y * 200 + x) * 4;
            assert_eq!(rgba[r_off], bgra[b_off + 2]);
            assert_eq!(rgba[r_off + 1], bgra[b_off + 1]);
            assert_eq!(rgba[r_off + 2], bgra[b_off]);
            assert_eq!(rgba[r_off + 3], bgra[b_off + 3]);
        }
    }

    #[test]
    fn driver_v4_snapshot_exec_and_mcp_schema() {
        let mut s = BloodSurface::new(WidgetKind::Charts, 640, 360, 1.0).expect("create");
        let snap_json = s.driver_snapshot_json().expect("snapshot json");
        assert!(snap_json.contains("\"app_name\":\"bm_cabi_surface\""));
        assert!(snap_json.contains("\"ref_id\":\"@e2\""));
        assert!(snap_json.contains("\"test_id\":\"btn_pause\""));
        assert!(snap_json.contains("\"route\":\"/charts\""));

        let compact = s.driver_compact_snapshot().expect("compact snapshot");
        assert!(compact.starts_with("[page=/charts 640x360 hash="));
        assert!(compact.contains("@e3 toggle \"Pause Animation\" #btn_pause"));

        let click_res = s
            .driver_exec_json(r#"{"id":"c1","cmd":"click","target":"@e3"}"#)
            .expect("click pause");
        assert!(click_res.contains("\"ok\":true"));

        let assert_res = s
            .driver_exec_json(
                r##"{"id":"a1","cmd":"assert_state","target":"#btn_pause","state":"checked","expected":true}"##,
            )
            .expect("assert pause checked");
        assert!(assert_res.contains("\"ok\":true"));

        let nav_res = s
            .driver_exec_json(r#"{"id":"n1","cmd":"navigate","route":"/theme/paper_light"}"#)
            .expect("navigate");
        assert!(nav_res.contains("\"ok\":true"));
        assert_eq!(s.theme(), ThemeId::PaperLight);
        assert_eq!(s.get_signal(SignalId::ThemeId).expect("theme signal"), 1);

        let snap_after = s.driver_snapshot_json().expect("snapshot after");
        assert!(snap_after.contains("\"route\":\"/theme/paper_light\""));
        assert!(snap_after.contains("\"value\":\"paper_light\""));

        let schema = driver_mcp_schema_json().expect("mcp schema");
        assert!(schema.contains("\"server\":\"bm_cabi_surface\""));
        assert!(schema.contains("\"name\":\"ui_snapshot\""));
        assert!(schema.contains("\"name\":\"set_theme\""));

        assert_eq!(s.driver_exec_json(""), Err(BmError::InvalidArg));
    }
}
