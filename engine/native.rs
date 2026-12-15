// Private Node-API adapter. All graph indices are prepared by makeGraph.
// No callbacks, external handles or retained pointers across queries.
mod layout;
use std::ffi::c_void;
use std::ptr::{null_mut, null};
type Handle = *mut c_void;
type Callback = unsafe extern "C" fn(Handle, Handle) -> Handle;
#[cfg_attr(windows, link(name = "node.exe", kind = "raw-dylib"))]
extern "C" {
    fn napi_get_cb_info(env: Handle, info: Handle, count: *mut usize, args: *mut Handle,
                        this: *mut Handle, data: *mut Handle) -> i32;
    fn napi_get_arraybuffer_info(env: Handle, buffer: Handle, data: *mut Handle,
                                 len: *mut usize) -> i32;
    fn napi_create_uint32(env: Handle, n: u32, result: *mut Handle) -> i32;
    fn napi_create_function(env: Handle, name: *const u8, len: usize, callback: Callback,
                            data: Handle, result: *mut Handle) -> i32;
}

unsafe extern "C" fn compute(env: Handle, info: Handle) -> Handle {
    let mut arg = null_mut();
    let mut count = 1;
    let mut ptr = null_mut();
    let mut size = 0;
    if napi_get_cb_info(env, info, &mut count, &mut arg, null_mut(), null_mut()) != 0
        || count != 1
        || napi_get_arraybuffer_info(env, arg, &mut ptr, &mut size) != 0
        || ptr.is_null() || size < 24 || size > isize::MAX as usize
        || ptr as usize % 4 != 0 || size % 4 != 0 {
        return null_mut();
    }
    // Ordinary ArrayBuffer only. Node keeps the argument alive throughout this
    // synchronous call. The slice is dropped before returning to Node.
    let answer = std::panic::catch_unwind(|| {
        let data = std::slice::from_raw_parts_mut(ptr.cast::<u32>(),size/4);
        let (n,m,a,b)=(data[0] as usize,data[1] as usize,data[2] as usize,data[3] as usize);
        if a>=n || b>=n || data.len() as u64 != 6*n as u64+m as u64+6 {
            return u32::MAX;
        }
        layout::relatives(&mut data[4..],n,m,a,b) as u32
    }).unwrap_or(u32::MAX);
    let mut result = null_mut();
    if napi_create_uint32(env, answer, &mut result)!=0 {return null_mut();}
    result
}

#[no_mangle]
pub unsafe extern "C" fn napi_register_module_v1(env: Handle, _exports: Handle) -> Handle {
    let mut function = null_mut();
    if napi_create_function(env, null(), 0, compute, null_mut(), &mut function)!=0 {
        return null_mut();
    }
    function
}
