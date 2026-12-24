//! DeepFilterNet3 plus a voice detector behind a plain C interface, so the
//! audio worklet can call it without any generated glue.
//! One frame is 480 samples: 10 ms at 48 kHz.

use df::tract::{DfParams, DfTract, RuntimeParams};
use ndarray::{ArrayView2, ArrayViewMut2};
use nnnoiseless::DenoiseState;

const FRAME: usize = 480;

// nothing here needs real randomness, but a dependency links against it
fn no_random(buf: &mut [u8]) -> Result<(), getrandom::Error> {
    buf.fill(0);
    Ok(())
}
getrandom::register_custom_getrandom!(no_random);

pub struct Denoiser {
    model: DfTract,
    raw_voice: Box<DenoiseState<'static>>,
    clean_voice: Box<DenoiseState<'static>>,
    input: [f32; FRAME],
    output: [f32; FRAME],
    scaled: [f32; FRAME],
    unused: [f32; FRAME],
    /// signal to noise as the model hears it (dB), voice chance before and after filtering
    info: [f32; 3],
}

fn voice(state: &mut DenoiseState<'static>, from: &[f32; FRAME], scaled: &mut [f32; FRAME], unused: &mut [f32; FRAME]) -> f32 {
    // RNNoise works on 16 bit sized samples
    for (to, from) in scaled.iter_mut().zip(from) {
        *to = from * 32768.0;
    }
    state.process_frame(unused, scaled)
}

#[no_mangle]
pub extern "C" fn denoiser_new(limit_db: f32) -> *mut Denoiser {
    let runtime = RuntimeParams::default_with_ch(1).with_atten_lim(limit_db);
    let Ok(model) = DfTract::new(DfParams::default(), &runtime) else {
        return std::ptr::null_mut();
    };
    if model.hop_size != FRAME {
        return std::ptr::null_mut();
    }
    Box::into_raw(Box::new(Denoiser {
        model,
        raw_voice: DenoiseState::new(),
        clean_voice: DenoiseState::new(),
        input: [0.0; FRAME],
        output: [0.0; FRAME],
        scaled: [0.0; FRAME],
        unused: [0.0; FRAME],
        info: [0.0; 3],
    }))
}

/// # Safety
/// `d` comes from `denoiser_new` and has not been freed.
#[no_mangle]
pub unsafe extern "C" fn denoiser_input(d: *mut Denoiser) -> *mut f32 {
    (*d).input.as_mut_ptr()
}

/// # Safety
/// `d` comes from `denoiser_new` and has not been freed.
#[no_mangle]
pub unsafe extern "C" fn denoiser_output(d: *mut Denoiser) -> *mut f32 {
    (*d).output.as_mut_ptr()
}

/// # Safety
/// `d` comes from `denoiser_new` and has not been freed.
#[no_mangle]
pub unsafe extern "C" fn denoiser_info(d: *mut Denoiser) -> *mut f32 {
    (*d).info.as_mut_ptr()
}

/// Filter the frame in `denoiser_input` into `denoiser_output`. 0 when it failed.
///
/// # Safety
/// `d` comes from `denoiser_new` and has not been freed.
#[no_mangle]
pub unsafe extern "C" fn denoiser_process(d: *mut Denoiser) -> i32 {
    let d = &mut *d;
    let input = ArrayView2::from_shape((1, FRAME), &d.input[..]).unwrap();
    let output = ArrayViewMut2::from_shape((1, FRAME), &mut d.output[..]).unwrap();
    let Ok(snr) = d.model.process(input, output) else {
        return 0;
    };
    d.info[0] = snr;
    d.info[1] = voice(&mut d.raw_voice, &d.input, &mut d.scaled, &mut d.unused);
    d.info[2] = voice(&mut d.clean_voice, &d.output, &mut d.scaled, &mut d.unused);
    1
}

/// # Safety
/// `d` comes from `denoiser_new` and is not used again.
#[no_mangle]
pub unsafe extern "C" fn denoiser_free(d: *mut Denoiser) {
    drop(Box::from_raw(d));
}
