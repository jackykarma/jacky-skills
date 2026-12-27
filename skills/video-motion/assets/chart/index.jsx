import React from 'react';
import {AbsoluteFill, Composition, Easing, interpolate, registerRoot, useCurrentFrame, useVideoConfig} from 'remotion';

function dimensions({props}) {
  const {width, height, fps, frames, title, unit, source, rows} = props;
  if (![width,height,fps,frames].every(n => Number.isInteger(n) && n > 0) ||
      frames < fps || ![title, unit, source].every(x => typeof x === 'string' && x.trim()) ||
      !Array.isArray(rows) || !rows.length || rows.length > 6 ||
      rows.some(r => typeof r.label !== 'string' || !r.label.trim() || !Number.isFinite(r.value))) {
    throw new Error('Provide frame settings, title, unit, source and 1–6 labelled finite values.');
  }
  return {width, height, fps, durationInFrames: frames};
}

function Chart({title, unit, source, rows, font = 'Noto Sans SC, Microsoft YaHei, sans-serif'}) {
  const f = useCurrentFrame();
  const {width:w, height:h, durationInFrames:n} = useVideoConfig();
  const em = Math.min(w,h)/25;
  const values = rows.map(r => r.value);
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  const x = v => w*(0.29 + 0.48*(v-lo)/(hi-lo || 1));
  const y = i => h*(0.25 + (i+0.5)*0.46/rows.length);
  const thickness = Math.min(em*1.1, h*0.24/rows.length);
  return <AbsoluteFill style={{backgroundColor:'#101f23'}}>
    <svg width={w} height={h} fill="#faf6e8" fontFamily={font}>
      <text x={w*.065} y={h*.13} fontSize={em*1.34} fontWeight="700">{title}</text>
      <text x={w*.065} y={h*.20} fontSize={em*.74} fill="#acc4c4">{unit}</text>
      <path d={`M${x(0)},${h*.25} v${h*.46}`} stroke="#afc0bc" strokeWidth="2"/>
      {rows.map(({label,value}, i) => {
        const t = interpolate(f,[n*.08,n*.59],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.inOut(Easing.cubic)});
        const end = x(value*t);
        return <g key={i} fontSize={em*.85}>
          <text x={w*.255} y={y(i)} textAnchor="end" dominantBaseline="central">{label}</text>
          <rect x={Math.min(x(0),end)} y={y(i)-thickness/2} width={Math.abs(end-x(0))} height={thickness} fill={value<0?'#ff9c76':'#68e6c2'}/>
          <text x={w*.93} y={y(i)} textAnchor="end" dominantBaseline="central" fontWeight="600">{value}</text>
        </g>;
      })}
      <text x={w*.065} y={h*.80} fontSize={em*.64} fill="#acc4c4">{source}</text>
    </svg>
  </AbsoluteFill>;
}

registerRoot(() => <Composition id="Compare" component={Chart} durationInFrames={90}
  width={1920} height={1080} fps={30} calculateMetadata={dimensions}/>);
