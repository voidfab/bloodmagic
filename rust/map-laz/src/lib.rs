//! Optional LAZ codec for a single, short-lived Map Atlas worker.
//! Blood owns LAS validation, projection, measurement and rendering inputs.
//! This module expands selected records byte for byte, without interpreting
//! their coordinates. No WASI, host I/O, allocator ABI or generated JS.
#![deny(unsafe_code)]

use laz::{LasZipDecompressor, LazItemRecordBuilder, LazVlr};
use std::cell::RefCell;
use std::io::Cursor;

// The worker gets a fresh module per file. The two buffers remain owned by
// Rust for its lifetime. JS copies the result before destroying the worker.
thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[allow(unsafe_code)] // Export a stable name in this isolated WASM module.
#[unsafe(no_mangle)]
pub extern "C" fn reserve(len: usize) -> *mut u8 {
    if !(227..=96 * 1024 * 1024).contains(&len) {
        return std::ptr::null_mut();
    }
    INPUT.with_borrow_mut(|data| {
        data.resize(len, 0);
        data.as_mut_ptr()
    })
}

fn laszip(prefix: &[u8]) -> Option<LazVlr> {
    let mut offset = u16::from_le_bytes(prefix.get(94..96)?.try_into().ok()?) as usize;
    let n = u32::from_le_bytes(prefix.get(100..104)?.try_into().ok()?);
    for _ in 0..n {
        let header = prefix.get(offset..offset + 54)?;
        let len = u16::from_le_bytes([header[20], header[21]]) as usize;
        offset += 54;
        let data = prefix.get(offset..offset + len)?;
        if header[2..18].starts_with(b"laszip encoded")
            && u16::from_le_bytes([header[18], header[19]]) == 22204
        {
            return LazVlr::from_buffer(data).ok();
        }
        offset += len;
    }
    None
}

fn sample(
    input: &[u8],
    offset: usize,
    count: usize,
    size: usize,
    stride: usize,
) -> Option<Vec<u8>> {
    if !(1..=25_000_000).contains(&count)
        || !(20..=128).contains(&size)
        || stride == 0
        || count.div_ceil(stride) > 240_000
    {
        return None;
    }
    let vlr = laszip(input.get(..offset)?)?;
    let format = input[104] & 0x7f;
    // Both the public LAS header and LASzip record must agree on the
    // structure of each output record, including any trailing extra bytes.
    let layout = |extra| LazItemRecordBuilder::default_for_point_format_id(format, extra).ok();
    let base: u16 = layout(0)?.iter().map(|item| item.size()).sum();
    let expected = layout((size as u16).checked_sub(base)?)?;
    if vlr.items_size() != size as u64
        || vlr.items().len() != expected.len()
        || vlr
            .items()
            .iter()
            .zip(expected)
            .any(|(a, b)| a.item_type() != b.item_type() || a.size() != b.size())
    {
        return None;
    }

    let mut source = Cursor::new(input);
    source.set_position(offset as u64);
    let mut decoder = LasZipDecompressor::new(source, vlr).ok()?;
    let mut records = Vec::with_capacity(count.div_ceil(stride) * size);
    let mut point = [0u8; 128];
    for i in 0..count {
        decoder.decompress_one(&mut point[..size]).ok()?;
        if i % stride == 0 {
            records.extend_from_slice(&point[..size]);
        }
    }
    Some(records)
}

#[allow(unsafe_code)] // Export a stable name in this isolated WASM module.
#[unsafe(no_mangle)]
pub extern "C" fn decode(offset: usize, count: usize, size: usize, stride: usize) -> *const u8 {
    INPUT.with_borrow(|data| match sample(data, offset, count, size, stride) {
        None => std::ptr::null(),
        Some(records) => OUTPUT.with_borrow_mut(|out| {
            *out = records;
            out.as_ptr()
        }),
    })
}
