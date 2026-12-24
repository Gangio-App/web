# Open source parts of GangioDFVR

- **DeepFilterNet3** (code and model), Hendrik Schröter, MIT or Apache-2.0: https://github.com/Rikorose/DeepFilterNet
- **nnnoiseless**, a Rust port of RNNoise by Jean-Marc Valin and others, BSD-3-Clause: https://github.com/jneem/nnnoiseless
- **tract**, Sonos, MIT or Apache-2.0: https://github.com/sonos/tract

## DeepFilterNet

The MIT License (MIT)
Copyright (c) 2021 Hendrik Schröter

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## nnnoiseless

Copyright (c) 2020, Joe Neeman
Copyright (c) 2017, Mozilla
Copyright (c) 2007-2017, Jean-Marc Valin
Copyright (c) 2005-2017, Xiph.Org Foundation
Copyright (c) 2003-2004, Mark Borgerding

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

- Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.

- Redistributions in binary form must reproduce the above copyright
notice, this list of conditions and the following disclaimer in the
documentation and/or other materials provided with the distribution.

- Neither the name of the Xiph.Org Foundation nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
``AS IS'' AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED.  IN NO EVENT SHALL THE FOUNDATION
OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

## tract

Permission is hereby granted, free of charge, to any
person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the
Software without restriction, including without
limitation the rights to use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software
is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice
shall be included in all copies or substantial portions
of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF
ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT
SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR
IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.

## Every other library inside `denoise.bin`

| Library | License |
| --- | --- |
| [addr2line 0.21.0](https://github.com/gimli-rs/addr2line) | Apache-2.0 OR MIT |
| [adler 1.0.2](https://github.com/jonas-schievink/adler.git) | 0BSD OR MIT OR Apache-2.0 |
| [ahash 0.8.11](https://github.com/tkaitchuck/ahash) | MIT OR Apache-2.0 |
| [aho-corasick 1.1.3](https://github.com/BurntSushi/aho-corasick) | Unlicense OR MIT |
| [anyhow 1.0.82](https://github.com/dtolnay/anyhow) | MIT OR Apache-2.0 |
| [anymap3 1.1.0](https://github.com/reivilibre/anymap3) | BlueOak-1.0.0 OR MIT OR Apache-2.0 |
| [array-init 2.1.0](https://github.com/Manishearth/array-init/) | MIT OR Apache-2.0 |
| [backtrace 0.3.71](https://github.com/rust-lang/backtrace-rs) | MIT OR Apache-2.0 |
| [bit-set 0.5.3](https://github.com/contain-rs/bit-set) | MIT/Apache-2.0 |
| [bit-vec 0.6.3](https://github.com/contain-rs/bit-vec) | MIT/Apache-2.0 |
| [byteorder 1.5.0](https://github.com/BurntSushi/byteorder) | Unlicense OR MIT |
| [bytes 1.6.0](https://github.com/tokio-rs/bytes) | MIT |
| [cfg-if 1.0.0](https://github.com/alexcrichton/cfg-if) | MIT/Apache-2.0 |
| [const-random 0.1.18](https://github.com/tkaitchuck/constrandom) | MIT OR Apache-2.0 |
| [const-random-macro 0.1.16](https://github.com/tkaitchuck/constrandom) | MIT OR Apache-2.0 |
| [crc32fast 1.4.0](https://github.com/srijs/rust-crc32fast) | MIT OR Apache-2.0 |
| [crossbeam-channel 0.5.12](https://github.com/crossbeam-rs/crossbeam) | MIT OR Apache-2.0 |
| [crossbeam-utils 0.8.19](https://github.com/crossbeam-rs/crossbeam) | MIT OR Apache-2.0 |
| crunchy 0.2.2 | MIT |
| [derive-new 0.5.9](https://github.com/nrc/derive-new) | MIT |
| [dlv-list 0.5.2](https://github.com/sgodwincs/dlv-list-rs) | MIT OR Apache-2.0 |
| [downcast-rs 1.2.1](https://github.com/marcianx/downcast-rs) | MIT/Apache-2.0 |
| [dyn-clone 1.0.17](https://github.com/dtolnay/dyn-clone) | MIT OR Apache-2.0 |
| [easyfft 0.4.2](https://github.com/WalterSmuts/easyfft) | MIT OR Apache-2.0 |
| [either 1.11.0](https://github.com/rayon-rs/either) | MIT OR Apache-2.0 |
| [filetime 0.2.23](https://github.com/alexcrichton/filetime) | MIT/Apache-2.0 |
| [flate2 1.0.30](https://github.com/rust-lang/flate2-rs) | MIT OR Apache-2.0 |
| [generic_singleton 0.5.3](https://github.com/WalterSmuts/generic_singleton) | MIT OR Apache-2.0 |
| [getrandom 0.2.14](https://github.com/rust-random/getrandom) | MIT OR Apache-2.0 |
| [gimli 0.28.1](https://github.com/gimli-rs/gimli) | MIT OR Apache-2.0 |
| [half 2.4.1](https://github.com/starkat99/half-rs) | MIT OR Apache-2.0 |
| [hashbrown 0.14.5](https://github.com/rust-lang/hashbrown) | MIT OR Apache-2.0 |
| [itertools 0.10.5](https://github.com/rust-itertools/itertools) | MIT/Apache-2.0 |
| [itertools 0.12.1](https://github.com/rust-itertools/itertools) | MIT OR Apache-2.0 |
| [lazy_static 1.4.0](https://github.com/rust-lang-nursery/lazy-static.rs) | MIT/Apache-2.0 |
| [libc 0.2.154](https://github.com/rust-lang/libc) | MIT OR Apache-2.0 |
| [libm 0.2.8](https://github.com/rust-lang/libm) | MIT OR Apache-2.0 |
| [lock_api 0.4.12](https://github.com/Amanieu/parking_lot) | MIT OR Apache-2.0 |
| [log 0.4.21](https://github.com/rust-lang/log) | MIT OR Apache-2.0 |
| [maplit 1.0.2](https://github.com/bluss/maplit) | MIT/Apache-2.0 |
| [matrixmultiply 0.3.8](https://github.com/bluss/matrixmultiply/) | MIT/Apache-2.0 |
| [memchr 2.7.2](https://github.com/BurntSushi/memchr) | Unlicense OR MIT |
| [memmap2 0.9.4](https://github.com/RazrFalcon/memmap2-rs) | MIT OR Apache-2.0 |
| [minimal-lexical 0.2.1](https://github.com/Alexhuszagh/minimal-lexical) | MIT/Apache-2.0 |
| [miniz_oxide 0.7.2](https://github.com/Frommi/miniz_oxide/tree/master/miniz_oxide) | MIT OR Zlib OR Apache-2.0 |
| [ndarray 0.15.6](https://github.com/rust-ndarray/ndarray) | MIT OR Apache-2.0 |
| [nom 7.1.3](https://github.com/Geal/nom) | MIT |
| [num-complex 0.4.5](https://github.com/rust-num/num-complex) | MIT OR Apache-2.0 |
| [num-integer 0.1.46](https://github.com/rust-num/num-integer) | MIT OR Apache-2.0 |
| [num-traits 0.2.19](https://github.com/rust-num/num-traits) | MIT OR Apache-2.0 |
| [object 0.32.2](https://github.com/gimli-rs/object) | Apache-2.0 OR MIT |
| [once_cell 1.19.0](https://github.com/matklad/once_cell) | MIT OR Apache-2.0 |
| [ordered-multimap 0.7.3](https://github.com/sgodwincs/ordered-multimap-rs) | MIT |
| [parking_lot 0.12.2](https://github.com/Amanieu/parking_lot) | MIT OR Apache-2.0 |
| [parking_lot_core 0.9.10](https://github.com/Amanieu/parking_lot) | MIT OR Apache-2.0 |
| [paste 1.0.14](https://github.com/dtolnay/paste) | MIT OR Apache-2.0 |
| [ppv-lite86 0.2.17](https://github.com/cryptocorrosion/cryptocorrosion) | MIT/Apache-2.0 |
| [primal-check 0.3.3](https://github.com/huonw/primal) | MIT OR Apache-2.0 |
| [proc-macro2 1.0.81](https://github.com/dtolnay/proc-macro2) | MIT OR Apache-2.0 |
| [prost 0.11.9](https://github.com/tokio-rs/prost) | Apache-2.0 |
| [prost-derive 0.11.9](https://github.com/tokio-rs/prost) | Apache-2.0 |
| [quote 1.0.36](https://github.com/dtolnay/quote) | MIT OR Apache-2.0 |
| [rand 0.8.5](https://github.com/rust-random/rand) | MIT OR Apache-2.0 |
| [rand_chacha 0.3.1](https://github.com/rust-random/rand) | MIT OR Apache-2.0 |
| [rand_core 0.6.4](https://github.com/rust-random/rand) | MIT OR Apache-2.0 |
| [rand_distr 0.4.3](https://github.com/rust-random/rand) | MIT OR Apache-2.0 |
| [rawpointer 0.2.1](https://github.com/bluss/rawpointer/) | MIT/Apache-2.0 |
| [realfft 3.3.0](https://github.com/HEnquist/realfft) | MIT |
| [regex 1.10.4](https://github.com/rust-lang/regex) | MIT OR Apache-2.0 |
| [regex-automata 0.4.6](https://github.com/rust-lang/regex/tree/master/regex-automata) | MIT OR Apache-2.0 |
| [regex-syntax 0.8.3](https://github.com/rust-lang/regex/tree/master/regex-syntax) | MIT OR Apache-2.0 |
| [rubato 0.14.1](https://github.com/HEnquist/rubato) | MIT |
| [rust-ini 0.21.0](https://github.com/zonyitoo/rust-ini) | MIT |
| [rustc-demangle 0.1.23](https://github.com/alexcrichton/rustc-demangle) | MIT/Apache-2.0 |
| [rustfft 6.2.0](https://github.com/ejmahler/RustFFT) | MIT OR Apache-2.0 |
| [same-file 1.0.6](https://github.com/BurntSushi/same-file) | Unlicense/MIT |
| [scan_fmt 0.2.6](https://github.com/wlentz/scan_fmt) | MIT |
| [scopeguard 1.2.0](https://github.com/bluss/scopeguard) | MIT OR Apache-2.0 |
| [serde 1.0.200](https://github.com/serde-rs/serde) | MIT OR Apache-2.0 |
| [smallvec 1.13.2](https://github.com/servo/rust-smallvec) | MIT OR Apache-2.0 |
| [strength_reduce 0.2.4](http://github.com/ejmahler/strength_reduce) | MIT OR Apache-2.0 |
| [string-interner 0.15.0](https://github.com/robbepop/string-interner) | MIT/Apache-2.0 |
| [syn 1.0.109](https://github.com/dtolnay/syn) | MIT OR Apache-2.0 |
| [syn 2.0.60](https://github.com/dtolnay/syn) | MIT OR Apache-2.0 |
| [tar 0.4.40](https://github.com/alexcrichton/tar-rs) | MIT/Apache-2.0 |
| [thiserror 1.0.59](https://github.com/dtolnay/thiserror) | MIT OR Apache-2.0 |
| [thiserror-impl 1.0.59](https://github.com/dtolnay/thiserror) | MIT OR Apache-2.0 |
| tiny-keccak 2.0.2 | CC0-1.0 |
| [transpose 0.2.3](https://github.com/ejmahler/transpose) | MIT OR Apache-2.0 |
| [trim-in-place 0.1.7](https://github.com/magiclen/trim-in-place) | MIT |
| [unicode-ident 1.0.12](https://github.com/dtolnay/unicode-ident) | (MIT OR Apache-2.0) AND Unicode-DFS-2016 |
| [walkdir 2.5.0](https://github.com/BurntSushi/walkdir) | Unlicense/MIT |
| [zerocopy 0.7.33](https://github.com/google/zerocopy) | BSD-2-Clause OR Apache-2.0 OR MIT |
