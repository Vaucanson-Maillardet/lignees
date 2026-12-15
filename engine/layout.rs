// The browser supplies indices only. No names, identifiers or raw facts cross this interface.
use std::cell::RefCell;
thread_local! { static ARENA: RefCell<Vec<u32>> = const { RefCell::new(Vec::new()) }; }

#[no_mangle]
pub extern "C" fn reserve(words: usize) -> *mut u32 {
    ARENA.with_borrow_mut(|a| {
        a.resize(words, 0);
        a.as_mut_ptr()
    })
}

// Isotonic regression after subtracting the required spacing. Consecutive
// conflicting blocks share the least-squares displacement.
#[no_mangle]
pub extern "C" fn space(n: usize) {
    ARENA.with_borrow_mut(|a| {
        let (data, _) = a.split_at_mut(4*n);
        let mut blocks: Vec<(f64, usize)> = Vec::new();
        let read = |i| f64::from_bits(data[i] as u64 | ((data[i+1] as u64)<<32));
        for i in 0..n {
            let mut s=read(i*4)-read(i*4+2);
            let mut len=1;
            while let Some(&(v,k))=blocks.last() {
                if v * len as f64 <= s * k as f64 {break;}
                blocks.pop(); s+=v;len+=k;
            }
            blocks.push((s,len));
        }
        let mut i=0;
        for (sum,k) in blocks {
            let offset=sum/k as f64;
            for _ in 0..k {
                let v=f64::from_bits(data[i+2] as u64 | ((data[i+3] as u64)<<32));
                let bits=(v+offset).to_bits();
                data[i]=bits as u32;data[i+1]=(bits>>32) as u32;i+=4;
            }
        }
    })
}

// CSR adjacency and iterative Tarjan traversal. A bridge separates two
// substantial groups only when BOTH sides contain at least sixteen people.
pub fn network(n:usize, edges:&[u32], flags:&mut [u32], xy:&mut [u32])->usize {
    let mut offsets=vec![0usize;n+1];
    for e in edges.chunks_exact(3) {
        offsets[e[0] as usize+1]+=1;offsets[e[1] as usize+1]+=1;
    }
    for i in 1..=n {offsets[i]+=offsets[i-1];}
    let mut adj=vec![(0u32,0u32);offsets[n]];
    let mut cursor=offsets[..n].to_vec();
    for (i,e) in edges.chunks_exact(3).enumerate() {
        for (a,b) in [(e[0] as usize,e[1]),(e[1] as usize,e[0])] {
            adj[cursor[a]]=(b,i as u32);cursor[a]+=1;
        }
    }
    cursor.copy_from_slice(&offsets[..n]);
    let mut num=vec![0;n];let mut low=vec![0;n];
    let mut stack=Vec::new();let mut bridges=Vec::new();
    let mut groups=0;let mut clock=0usize;
    flags.fill(0);
    for root in 0..n {
        if num[root]!=0 || offsets[root]==offsets[root+1] {continue;}
        groups+=1;let first=clock;
        clock+=1;num[root]=clock;low[root]=clock;
        stack.push((root,u32::MAX));
        while let Some(&(i,via))=stack.last() {
            if cursor[i]<offsets[i+1] {
                let (j,idx)=adj[cursor[i]];cursor[i]+=1;
                if idx==via {continue;}
                let j=j as usize;
                if num[j]==0 {
                    clock+=1;num[j]=clock;low[j]=clock;stack.push((j,idx));
                }else{low[i]=low[i].min(num[j]);}
            }else{
                stack.pop();
                if let Some(&(p,_))=stack.last() {
                    low[p]=low[p].min(low[i]);
                    if low[i]>num[p] {bridges.push((via,clock+1-num[i]));}
                }
            }
        }
        for (idx,count) in bridges.drain(..) {
            flags[idx as usize]=if count>=16 && clock-first-count>=16 {2}else{1};
        }
    }
    drop((num,low,stack,cursor));
    let mut seen=vec![false;n];
    let mut order=Vec::with_capacity(n);
    let mut clusters=Vec::new();
    for root in 0..n {
        if seen[root] || offsets[root]==offsets[root+1] {continue;}
        let start=order.len();
        seen[root]=true; order.push(root);
        let mut k=start;
        while k<order.len() {
            let i=order[k];k+=1;
            for &(j,e) in &adj[offsets[i]..offsets[i+1]] {
                let j=j as usize;
                if !seen[j] && flags[e as usize]!=2 {seen[j]=true;order.push(j);}
            }
        }
        clusters.push((start,order.len()-start));
    }
    clusters.sort_unstable_by_key(|&(start,len)|(usize::MAX-len,start));
    let mut points=vec![(0f32,0f32);n];
    let mut weights=vec![0f32;n];
    for i in 0..n {weights[i]=((offsets[i+1]-offsets[i]+1) as f32).log2().min(4.0);}
    // Place successively smaller islands on concentric rings. The angular
    // half-width of a disc is asin(radius / distance). Disjoint cones and a
    // radial gap between rings guarantee separation without pairwise scans.
    let radius=|len:usize| (len as f32).sqrt()*4.0+6.0;
    let mut extent=0f32;
    let mut ring=0f32;
    let mut angle=0f32;
    let mut phase=0f32;
    let mut next=vec![usize::MAX;n];
    for (start,len) in clusters {
        let r=radius(len);
        let margin=r+3.0;
        let (cx,cy)=if extent==0.0 {
            extent=margin;
            (0.,0.)
        }else{
            if ring==0. || angle+2.*(margin/ring).asin()>std::f32::consts::TAU {
                ring=extent+margin;
                extent=ring+margin;
                phase+=2.399963;
                angle=0.;
            }
            let half=(margin/ring).asin();
            let a=phase+angle+half;
            angle+=half*2.;
            (a.cos()*ring,a.sin()*ring)
        };
        let group=&order[start..start+len];
        let (mut co,mut si)=(1f32,0f32);
        for (k,&i) in group.iter().enumerate() {
            let distance=(k as f32).sqrt()*4.0;
            points[i]=(co*distance,si*distance);
            (co,si)=(-0.7373689*co-0.6754903*si,0.6754903*co-0.7373689*si);
        }
        let side=(r*0.25).ceil() as usize+5;
        let mut heads=vec![usize::MAX;side*side];
        for pass in 0..14 {
            heads.fill(usize::MAX);
            for &i in group {
                let (mut u,mut v)=points[i];
                if pass<9 {
                    let mut fx=-u*0.012*weights[i];let mut fy=-v*0.012*weights[i];
                    let inv=1.0/((offsets[i+1]-offsets[i]) as f32).sqrt();
                    for &(j,e) in &adj[offsets[i]..offsets[i+1]] {
                        let e=e as usize;
                        if flags[e]==2 {continue;}
                        let (a,b)=points[j as usize];let dx=a-u;let dy=b-v;
                        let dist=(dx*dx+dy*dy).sqrt();
                        if dist>9.0 {
                            let force=(0.18*(1.0-9.0/dist)).min(0.14)*inv*if edges[e*3+2]==1 {1.0}else{0.6};
                            fx+=dx*force;fy+=dy*force;
                        }
                    }
                    let f=3.0/(fx*fx+fy*fy).sqrt().max(3.0);
                    u+=fx*f;v+=fy*f;
                }
                let scale=(r-2.0)/(u*u+v*v).sqrt().max(r-2.0);
                u*=scale;v*=scale;
                let cell=2+((u+r)/8.0) as usize+side*(2+((v+r)/8.0) as usize);
                for line in [cell-side,cell,cell+side] {
                    for &head in &heads[line-1..=line+1] {
                        let mut j=head;
                        while j!=usize::MAX {
                            let (a,b)=points[j];let dx=u-a;let dy=v-b;
                            let min=3.2+0.6*(weights[i]+weights[j]);
                            let d2=dx*dx+dy*dy;
                            if d2<min*min {
                                let f=0.5*(min/d2.sqrt().max(0.001)-1.0);
                                u+=dx*f;v+=dy*f;points[j]=(a-dx*f,b-dy*f);
                            }
                            j=next[j];
                        }
                    }
                }
                points[i]=(u,v);next[i]=heads[cell];heads[cell]=i;
            }
        }
        for &i in group {points[i].0+=cx;points[i].1+=cy;}
    }
    let inner=extent+6.;
    let scale=1./(inner*inner+((n-order.len()) as f32)*18.).sqrt();
    let mut free=0;
    for i in 0..n {
        let (u,v)=if seen[i] {points[i]} else {
            let a=free as f32*2.399963;
            let d=(inner*inner+free as f32*18.).sqrt();
            free+=1;(a.cos()*d,a.sin()*d)
        };
        xy[2*i]=(u*scale).to_bits();
        xy[2*i+1]=(v*scale).to_bits();
    }
    groups
}

#[no_mangle]
pub extern "C" fn solve(n:usize,m:usize)->usize {
    ARENA.with_borrow_mut(|arena|{
        let (edges,rest)=arena.split_at_mut(3*m);
        let (flags,xy)=rest.split_at_mut(m);
        network(n,edges,flags,xy)
    })
}

// Child adjacency is already sorted by the evidence-preserving date comparator.
// Use two passes, without recursion even for very deep pedigrees.
#[no_mangle]
pub extern "C" fn descent(n:usize, count:usize)->f64 {
    ARENA.with_borrow_mut(|arena|{
        let (order,rest)=arena.split_at_mut(count);
        let (starts,rest)=rest.split_at_mut(n+1);
        let (children,rest)=rest.split_at_mut(count-1);
        let (side,output)=rest.split_at_mut(n);
        let mut bounds=vec![(0f64,0f64);n];
        let mut x=vec![0f64;n];
        for &idx in order.iter().rev(){
            let i=idx as usize;
            let partner=(side[i] as i32 as f64)*212.;
            let kids=&children[starts[i] as usize..starts[i+1] as usize];
            let mut l=partner.min(0.);let mut r=partner.max(0.);
            if !kids.is_empty(){
                let mut end=0.;
                for &j in kids {
                    let j=j as usize;
                    x[j]=end-bounds[j].0;
                    end=x[j]+bounds[j].1+212.;
                }
                let shift=(partner-x[kids[0] as usize]-x[kids[kids.len()-1] as usize])*0.5;
                for &j in kids{x[j as usize]+=shift;}
                l=l.min(shift);r=r.max(end-212.+shift);
            }
            bounds[i]=(l,r);
        }
        let (left,right)=bounds[order[0] as usize];
        x[order[0] as usize]=-(left+right)*0.5;
        for &i in order.iter(){
            let i=i as usize;
            for &j in &children[starts[i] as usize..starts[i+1] as usize] {
                x[j as usize]+=x[i];
            }
            let bits=x[i].to_bits();
            output[2*i]=bits as u32;output[2*i+1]=(bits>>32) as u32;
        }
        right-left+340.
    })
}

// Parent-only search, distinct from the undirected shortest social path.
// The two queues double as touched lists, so a sparse query never clears
// two million-element distance tables. Zero is unvisited, start is one.
fn ascend(start: usize, offsets: &[u32], parents: &[u32], dist: &mut [u32], queue: &mut [u32]) -> usize {
    let mut head = 0;
    let mut tail = 1;
    queue[0] = start as u32;
    dist[start] = 1;
    while head < tail {
        let v = queue[head] as usize;
        head += 1;
        for &p in &parents[offsets[v] as usize..offsets[v + 1] as usize] {
            if dist[p as usize] == 0 {
                dist[p as usize] = dist[v] + 1;
                queue[tail] = p;
                tail += 1;
            }
        }
    }
    tail
}

#[no_mangle]
pub extern "C" fn kinship(n: usize, m: usize, a: usize, b: usize) -> usize {
    ARENA.with_borrow_mut(|arena| relatives(arena,n,m,a,b))
}

pub fn relatives(arena: &mut [u32], n: usize, m: usize, a: usize, b: usize) -> usize {
        let (offsets, rest) = arena.split_at_mut(n + 1);
        let (parents, rest) = rest.split_at_mut(m);
        let (left, rest) = rest.split_at_mut(n);
        let (right, rest) = rest.split_at_mut(n);
        let (first, rest) = rest.split_at_mut(n);
        let (second, result) = rest.split_at_mut(n);
        let nx = ascend(a, offsets, parents, left, first);
        let ny = ascend(b, offsets, parents, right, second);
        let mut degree = u32::MAX;
        let mut count = 0;
        for &i in &first[..nx] {
            let v = i as usize;
            if right[v] != 0 {
                let d = left[v] + right[v] - 2;
                if d < degree {
                    degree = d;
                    count = 0;
                }
                if d == degree {
                    count += 1;
                    result[count] = i;
                }
            }
            left[v] = 0;
        }
        for &i in &second[..ny] {
            right[i as usize] = 0;
        }
        result[0] = degree;
        count
}
