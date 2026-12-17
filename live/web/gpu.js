// The static geometry is uploaded once per layout. Panning only writes the
// camera and focus uniforms. Keep Canvas 2D for labels, traces and device loss.
globalThis.networkRenderer = async function (host, schedule) {
  if (!navigator.gpu) return;
  const adapter = await navigator.gpu.requestAdapter({
    powerPreference: "low-power",
  });
  if (!adapter || !host.isConnected) return;
  const device = await adapter.requestDevice();
  const layer = document.createElement("canvas");
  layer.className = "gpu";
  layer.setAttribute("aria-hidden", "true");
  let disposed = false,
    buffers = [],
    current,
    bind;
  function dispose() {
    if (disposed) return;
    disposed = true;
    layer.remove();
    for (const b of buffers) b.destroy();
    device.destroy();
  }
  try {
    const context = layer.getContext("webgpu");
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "premultiplied" });
    device.pushErrorScope("validation");
    const module = device.createShaderModule({
      code: `
      struct View { size:vec2f, pan:vec2f, zoom:f32, focus:f32, bridges:f32, density:f32 }
      struct Output { @builtin(position) pos:vec4f, @location(0) color:vec4f, @location(1) uv:vec2f }
      @group(0) @binding(0) var<uniform> view:View;
      @group(0) @binding(1) var<storage,read> points:array<vec4f>;
      @group(0) @binding(2) var<storage,read> links:array<vec4u>;
      fn position(p:vec2f)->vec4f{
        let px=p/view.size;
        return vec4f(px.x*2.-1.,1.-px.y*2.,0.,1.);
      }
      @vertex fn line(@builtin(vertex_index) i:u32)->Output{
        let e=links[i/2u];
        let index=e[i%2u];
        let p=points[index].xy*view.zoom+view.pan;
        let hot=f32(e.x)==view.focus || f32(e.y)==view.focus;
        var color=select(vec4f(.48,.44,.42,.08),vec4f(.54,.16,.28,.07),e.z==1u);
        if(e.w==2u){color.a=.45;}
        if(view.bridges>0.){color=select(vec4f(.17,.15,.14,.03),vec4f(.63,.32,.18,.9),e.w>0u);}
        if(hot){color=vec4f(.54,.16,.28,1.);}
        return Output(position(p),color,vec2f(0.));
      }
      @vertex fn dot(@builtin(vertex_index) i:u32,@builtin(instance_index) index:u32)->Output{
        let a=points[index];
        let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.));
        let uv=corners[i];
        let r=a.z*sqrt(view.zoom);
        // A subpixel sample must stay within the packed disc. Preserve area
        // through opacity when the raster footprint exceeds the real radius.
        let unit=a.z/max(1.,a.w);
        let sampleRadius=min(max(r,0.65/view.density),r+min(.4,unit*1.6)*sqrt(view.zoom));
        let p=a.xy*view.zoom+view.pan+uv*sampleRadius;
        var color=select(vec3f(.77,.56,.62),vec3f(.62,.27,.38),a.w>12.);
        if(a.w==0.){color=vec3f(.74,.71,.69);}
        if(f32(index)==view.focus){color=vec3f(.54,.16,.28);}
        return Output(position(p),vec4f(color,(r*r)/(sampleRadius*sampleRadius)),uv);
      }
      @fragment fn paint(o:Output)->@location(0) vec4f{
        return vec4f(o.color.rgb,o.color.a*(1.-smoothstep(.76,1.,length(o.uv))));
      }`,
    });
    const layout = device.createBindGroupLayout({
      entries: [0, 1, 2].map((binding) => ({
        binding,
        visibility: GPUShaderStage.VERTEX,
        buffer: { type: binding ? "read-only-storage" : "uniform" },
      })),
    });
    const pipelineLayout = device.createPipelineLayout({
      bindGroupLayouts: [layout],
    });
    const pipeline = (entryPoint, topology) =>
      device.createRenderPipelineAsync({
        layout: pipelineLayout,
        vertex: { module, entryPoint },
        primitive: { topology },
        fragment: {
          module,
          entryPoint: "paint",
          targets: [
            {
              format,
              blend: {
                color: {
                  srcFactor: "src-alpha",
                  dstFactor: "one-minus-src-alpha",
                },
                alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
              },
            },
          ],
        },
      });
    const [lines, dots] = await Promise.all([
      pipeline("line", "line-list"),
      pipeline("dot", "triangle-list"),
    ]);
    if ((await device.popErrorScope()) || !host.isConnected) {
      dispose();
      return;
    }
    const camera = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const upload = (data) => {
      const b = device.createBuffer({
        size: Math.max(data.byteLength, 16),
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
      if (data.length) device.queue.writeBuffer(b, 0, data);
      buffers.push(b);
      return b;
    };
    layer.hidden = true;
    host.prepend(layer);
    device.lost.then(() => {
      if (!disposed) {
        dispose();
        schedule();
      }
    });
    device.onuncapturederror = () => {
      dispose();
      schedule();
    };
    return {
      dispose,
      hide() {
        layer.hidden = true;
      },
      draw(packed, edges, focus, highlight, density) {
        if (disposed) return false;
        const { nodes, w, h, originX, originY, zoom } = packed;
        if (current !== packed) {
          if (
            Math.max(nodes.size, edges.length) * 16 >
            device.limits.maxStorageBufferBindingSize
          )
            return false;
          for (const b of buffers) b.destroy();
          buffers = [];
          const points = new Float32Array(4 * nodes.size);
          for (const n of nodes.values()) {
            const j = n.slot * 4;
            points[j] = n.px;
            points[j + 1] = n.py;
            points[j + 2] = n.baseRadius;
            points[j + 3] = n.adj.size;
          }
          const links = new Uint32Array(4 * edges.length);
          for (let i = 0; i < edges.length; i++) {
            const e = edges[i],
              j = i * 4;
            links[j] = e.u.slot;
            links[j + 1] = e.v.slot;
            links[j + 2] = e.family ? 1 : 0;
            links[j + 3] = e.cut ? 2 : e.bridge ? 1 : 0;
          }
          bind = device.createBindGroup({
            layout,
            entries: [camera, upload(points), upload(links)].map(
              (buffer, binding) => ({ binding, resource: { buffer } }),
            ),
          });
          current = packed;
        }
        const width = Math.round(w * density),
          height = Math.round(h * density);
        if (layer.width !== width || layer.height !== height) {
          layer.width = width;
          layer.height = height;
        }
        device.queue.writeBuffer(
          camera,
          0,
          new Float32Array([
            w,
            h,
            originX,
            originY,
            zoom,
            focus?.slot ?? -1,
            Number(highlight),
            density,
          ]),
        );
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: context.getCurrentTexture().createView(),
              loadOp: "clear",
              clearValue: [0, 0, 0, 0],
              storeOp: "store",
            },
          ],
        });
        pass.setBindGroup(0, bind);
        pass.setPipeline(lines);
        pass.draw(2 * edges.length);
        pass.setPipeline(dots);
        pass.draw(6, nodes.size);
        pass.end();
        device.queue.submit([encoder.finish()]);
        layer.hidden = false;
        return true;
      },
    };
  } catch {
    dispose();
  }
};
