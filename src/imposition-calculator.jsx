import { useState, useMemo, useRef, useEffect } from "react";

const PAPER_SIZES = [
  { label: "四六判", w: 788, h: 1091 },
  { label: "菊判",   w: 636, h: 939  },
  { label: "A列本判", w: 625, h: 880 },
  { label: "B列本判（JIS）", w: 765, h: 1085 },
  { label: "ハトロン判", w: 900, h: 1200 },
  { label: "A0", w: 841,  h: 1189 },
  { label: "A1", w: 594,  h: 841  },
  { label: "A2", w: 420,  h: 594  },
  { label: "A3", w: 297,  h: 420  },
  { label: "A4", w: 210,  h: 297  },
  { label: "A5", w: 148,  h: 210  },
  { label: "B0（JIS）", w: 1030, h: 1456 },
  { label: "B1（JIS）", w: 728,  h: 1030 },
  { label: "B2（JIS）", w: 515,  h: 728  },
  { label: "B3（JIS）", w: 364,  h: 515  },
  { label: "B4（JIS）", w: 257,  h: 364  },
  { label: "B5（JIS）", w: 182,  h: 257  },
  { label: "カスタム",  w: null, h: null  },
];

const CUTS = [
  { label: "全紙",   cols: 1, rows: 1 },
  { label: "２切",   cols: 2, rows: 1 },
  { label: "３切",   cols: 3, rows: 1 },
  { label: "４切",   cols: 2, rows: 2 },
  { label: "長３切", cols: 1, rows: 3 },
  { label: "６切",   cols: 3, rows: 2 },
  { label: "長６切", cols: 2, rows: 3 },
  { label: "８切",   cols: 4, rows: 2 },
  { label: "長８切", cols: 2, rows: 4 },
  { label: "９切",   cols: 3, rows: 3 },
  { label: "１２切", cols: 4, rows: 3 },
  { label: "１６切", cols: 4, rows: 4 },
];

// ── 用紙の候補に使う紙の一覧 ──────────────────
// 寸法は紙の表の書き方のまま「横×縦」。後ろの数字（縦）の向きに紙目が通る
//   例：65×95＝タテ目（長辺に紙目）、95×65＝ヨコ目（短辺に紙目）
// 板紙は cm で書く（unit:"cm"）。値段・銘柄・在庫区分は入れない（公開ページのため）
const PAPER_STOCKS = [
  { kind: "カードB", unit: "cm", weights: [
    { g: 190, sizes: [[65,95],[80,110]] },
    { g: 210, sizes: [[65,95],[80,110],[95,65]] },
    { g: 230, sizes: [[55,80],[65,95],[80,110],[95,65]] },
    { g: 260, sizes: [[55,80],[56,95],[65,80],[65,95],[80,110],[95,65]] },
    { g: 270, sizes: [[65,95],[80,110],[95,65]] },
    { g: 310, sizes: [[50,72],[50,81],[50,85],[50,90],[55,75],[55,80],[55,82],[55,89],[55,92],[56,65],[56,95],[60,71],[60,80],[60,90],[61,97],[65,80],[65,85],[65,95],[70,80],[72,88],[72,102],[80,55],[80,110],[89,126],[95,65],[102,72],[110,80]] },
    { g: 350, sizes: [[50,72],[50,81],[50,90],[55,75],[55,80],[55,92],[56,65],[56,85],[56,95],[60,72],[60,80],[60,90],[61,97],[63,72],[65,80],[65,85],[65,95],[70,80],[72,83],[72,102],[80,55],[80,110],[95,65],[102,72]] },
    { g: 400, sizes: [[50,72],[50,81],[55,75],[55,80],[55,92],[56,65],[56,66],[56,95],[60,72],[60,80],[61,97],[63,74],[65,80],[65,95],[68,83],[72,88],[72,102],[80,55],[80,110],[95,65]] },
    { g: 450, sizes: [[55,80],[56,65],[56,95],[65,80],[65,95],[72,102],[80,55],[80,110],[95,65]] },
    { g: 550, sizes: [[65,95],[80,110]] },
    { g: 600, sizes: [[65,95],[80,110]] },
  ]},
];

// ── 印刷機（通せる紙の大きさと厚紙の上限）。社内の印刷機スペック管理表から、機種名・寸法・坪量だけ写す ──
// 紙は長辺をクワエ側（用紙幅）にして通す。w＝用紙幅（長辺）、h＝用紙高（短辺）
// maxG：厚紙上限（g）、limitG：厚紙限界（g、上限を超えて限界までは「要相談」）
const PRESSES = [
  { name: "GL-837PA", maxW: 940,  maxH: 640, minW: 420, minH: 350, maxG: 260 },
  { name: "GL-640",   maxW: 1020, maxH: 720, minW: 520, minH: 360, maxG: 550 },
  { name: "LA-537",   maxW: 940,  maxH: 640, minW: 420, minH: 297, maxG: 260 },
  { name: "GL-629",   maxW: 700,  maxH: 500, minW: 364, minH: 257, maxG: 500 },
  { name: "GL-544",   maxW: 1120, maxH: 820, minW: 620, minH: 460, maxG: 550 },
  { name: "GL-640A",  maxW: 1050, maxH: 750, minW: 520, minH: 360, maxG: 350, limitG: 600 },
];

// 断裁後の紙（pw×ph、横長）と坪量 g を通せる印刷機。ask＝厚紙上限を超え限界以内（要相談）
function pressesFor(pw, ph, g) {
  return PRESSES.filter(p => pw <= p.maxW && ph <= p.maxH && pw >= p.minW && ph >= p.minH && g <= (p.limitG ?? p.maxG))
    .map(p => ({ name: p.name, ask: g > p.maxG }));
}

const ZONE_COLORS = [
  { fill: "#BFDBFE", stroke: "#2563EB" },
  { fill: "#BBF7D0", stroke: "#16A34A" },
  { fill: "#FED7AA", stroke: "#EA580C" },
  { fill: "#E9D5FF", stroke: "#9333EA" },
  { fill: "#FEE2E2", stroke: "#DC2626" },
  { fill: "#CFFAFE", stroke: "#0891B2" },
  { fill: "#FEF9C3", stroke: "#CA8A04" },
  { fill: "#FCE7F3", stroke: "#DB2777" },
];

// ── 単品計算 ──────────────────────────────
function calcImposition({ paperW, paperH, designW, designH, bleed, kuwae, kuwaeJiri, marginLR, gutterH, gutterV }) {
  const effW = designW + 2 * bleed;
  const effH = designH + 2 * bleed;
  const usableW = paperW - 2 * marginLR;
  const usableH = paperH - kuwae - kuwaeJiri;
  if (effW <= 0 || effH <= 0 || usableW <= 0 || usableH <= 0) return null;
  const calc = (ew, eh) => {
    const cols = Math.max(0, Math.floor((usableW + gutterH) / (ew + gutterH)));
    const rows = Math.max(0, Math.floor((usableH + gutterV) / (eh + gutterV)));
    const count = cols * rows;
    const yld = count > 0 ? (count * ew * eh) / (paperW * paperH) * 100 : 0;
    return { cols, rows, count, yield: yld, effW: ew, effH: eh };
  };
  return { normal: calc(effW, effH), rotated: calc(effH, effW), usableW, usableH };
}

// ── 複数絵柄計算 ──────────────────────────
function calcMultiLayout(items, paperW, paperH, kuwae, kuwaeJiri, marginLR, gutterH, gutterV, zoneGap) {
  const usableW = paperW - 2 * marginLR;
  const usableH = paperH - kuwae - kuwaeJiri;
  if (usableW <= 0 || usableH <= 0) return null;

  // まず各ゾーンの基本サイズを計算
  const zones = items.map((item, idx) => {
    const dW = item.rotate90 ? item.h : item.w;
    const dH = item.rotate90 ? item.w : item.h;
    const effW = dW + 2 * item.bleed;
    const effH = dH + 2 * item.bleed;
    const zoneW = item.cols * effW + Math.max(0, item.cols - 1) * gutterH;
    const zoneH = item.rows * effH + Math.max(0, item.rows - 1) * gutterV;
    const count = item.cols * item.rows;
    const sheetsNeeded = count > 0 ? Math.ceil(item.copies / count) : 0;
    const yld = count > 0 ? (count * effW * effH) / (paperW * paperH) * 100 : 0;
    const color = ZONE_COLORS[idx % ZONE_COLORS.length];
    return { ...item, dW, dH, effW, effH, zoneW, zoneH, count, sheetsNeeded, yld, color, posX: 0, posY: 0 };
  });

  // 配置計算（placement: "new_row" | "beside" | "above"）
  let rowStartY = 0, currentX = 0, rowHeight = 0;
  zones.forEach((zone, i) => {
    const gap = i > 0 ? (zone.gapBefore ?? zoneGap) : 0;
    if (i === 0 || zone.placement === "new_row") {
      if (i > 0) rowStartY += rowHeight + gap;
      zone.posX = 0;
      zone.posY = rowStartY;
      currentX = zone.zoneW;
      rowHeight = zone.zoneH;
    } else if (zone.placement === "beside") {
      zone.posX = currentX + gap;
      zone.posY = rowStartY;
      currentX = zone.posX + zone.zoneW;
      rowHeight = Math.max(rowHeight, zone.zoneH);
    } else if (zone.placement === "above") {
      const prev = zones[i - 1];
      zone.posX = prev.posX;
      zone.posY = prev.posY - zone.zoneH - gap;
    }
  });

  // posYが負になった場合は全体を下にシフト
  const minPosY = Math.min(...zones.map(z => z.posY));
  if (minPosY < 0) zones.forEach(z => z.posY -= minPosY);

  // 行ごとのグループ（above は前ゾーンと同じ列なのでグループには含めない）
  let rowGroups = [];
  let currentGroup = [];
  zones.forEach((zone, i) => {
    if (zone.placement === "above" && i > 0) return;
    if (i === 0 || zone.placement === "new_row") {
      if (currentGroup.length > 0) rowGroups.push(currentGroup);
      currentGroup = [zone];
    } else if (zone.placement === "beside") {
      currentGroup.push(zone);
    }
  });
  if (currentGroup.length > 0) rowGroups.push(currentGroup);

  // 横センタリング + 行内下揃え
  rowGroups.forEach(group => {
    const rowW = group[group.length - 1].posX + group[group.length - 1].zoneW;
    const offset = Math.max(0, (usableW - rowW) / 2);
    const rowMaxH = Math.max(...group.map(z => z.zoneH));
    group.forEach(zone => {
      zone.posX += offset;
      zone.posY += rowMaxH - zone.zoneH;
    });
  });

  // row揃え後に "above" ゾーンのposY・posXを再計算
  zones.forEach((zone, i) => {
    if (zone.placement === "above" && i > 0) {
      const prev = zones[i - 1];
      const gap = zone.gapBefore ?? zoneGap;
      const hAlign = zone.hAlign ?? "left";
      if (hAlign === "right") {
        zone.posX = prev.posX + prev.zoneW - zone.zoneW;
      } else if (hAlign === "center") {
        zone.posX = prev.posX + (prev.zoneW - zone.zoneW) / 2;
      } else {
        zone.posX = prev.posX;
      }
      zone.posY = prev.posY - zone.zoneH - gap;
    }
  });

  // 再度ネガティブposYを補正
  const minPosY2 = Math.min(...zones.map(z => z.posY));
  if (minPosY2 < 0) zones.forEach(z => z.posY -= minPosY2);

  // 実際のバウンディングボックスからtotalZonesHを計算
  const totalZonesH = Math.max(...zones.map(z => z.posY + z.zoneH)) - Math.min(...zones.map(z => z.posY));

  // 縦方向：全ゾーン（aboveを含む）のバウンディングボックスの底をusableHに合わせる
  const allMaxBottom = Math.max(...zones.map(z => z.posY + z.zoneH));
  const allMinTop    = Math.min(...zones.map(z => z.posY));
  const totalH = allMaxBottom - allMinTop;
  // 全体をクワエ側（底）に揃える
  const shiftY2 = usableH - allMaxBottom;
  zones.forEach(zone => { zone.posY += shiftY2; });
  const maxRowW = zones.reduce((max, z) => Math.max(max, z.posX + z.zoneW), 0);
  const finalMinY = Math.min(...zones.map(z => z.posY));
  const finalMaxY = Math.max(...zones.map(z => z.posY + z.zoneH));
  const fits = finalMinY >= 0 && finalMaxY <= usableH && maxRowW <= usableW;
  const maxSheets = zones.length > 0 ? Math.max(...zones.map(z => z.sheetsNeeded)) : 0;
  const spareH = usableH - finalMaxY;

  return { zones, totalZonesH: finalMaxY - Math.max(0, finalMinY), maxRowW, usableW, usableH, fits, maxSheets, spareH };
}

// ── 単品プレビュー ────────────────────────
function LayoutPreview({ paperW, paperH, result, rotated, bleed, kuwae, kuwaeJiri, marginLR, gutterH, gutterV, centerLayout, manualCols, manualRows, showWarning, maxCols, maxRows, svgRef, spareCalc, colGutters, rowGutters, grain, art, artDir }) {
  const canvasW = 520, canvasH = 220, pad = 12;
  const scale = Math.min((canvasW - pad * 2) / paperW, (canvasH - pad * 2) / paperH);
  const pw = paperW * scale, ph = paperH * scale;
  const ox = pad + (canvasW - pad * 2 - pw) / 2;
  const oy = pad + (canvasH - pad * 2 - ph) / 2;

  const grainLines = [];
  const gs = 12, gc = "#94A3B8", gm = 3;
  if (grain === "tate") {
    for (let y = oy+gm+gs; y < oy+ph-gm; y += gs) grainLines.push(<line key={y} x1={ox+gm} y1={y} x2={ox+pw-gm} y2={y} stroke={gc} strokeWidth={0.7} opacity={0.6}/>);
  } else {
    for (let x = ox+gm+gs; x < ox+pw-gm; x += gs) grainLines.push(<line key={x} x1={x} y1={oy+gm} x2={x} y2={oy+ph-gm} stroke={gc} strokeWidth={0.7} opacity={0.6}/>);
  }

  const mKuwae = kuwae * scale, mKuwaeJ = kuwaeJiri * scale, mLR = marginLR * scale;
  const uw = result ? result.usableW * scale : pw - mLR * 2;
  const uh = result ? result.usableH * scale : ph - mKuwae - mKuwaeJ;
  const noFit = !result || result.count === 0;
  const base = result ? (rotated ? result.rotated : result.normal) : null;
  const cols = base ? Math.min(manualCols, base.cols) : 0;
  const rows = base ? Math.min(manualRows, base.rows) : 0;

  const cells = [];
  let spareL = 0, spareR = 0, spareT = 0, spareB = 0;

  if (base && cols > 0 && rows > 0) {
    const iw = base.effW * scale, ih = base.effH * scale;
    const cg = (colGutters && colGutters.length === cols-1) ? colGutters.map(g => g*scale) : Array(Math.max(0,cols-1)).fill(gutterH*scale);
    const rg = (rowGutters && rowGutters.length === rows-1) ? rowGutters.map(g => g*scale) : Array(Math.max(0,rows-1)).fill(gutterV*scale);
    const totalW = cols*iw + cg.reduce((a,b)=>a+b,0);
    const totalH = rows*ih + rg.reduce((a,b)=>a+b,0);
    const spareWpx = uw - totalW, spareHpx = uh - totalH;
    const offX = spareCalc ? spareCalc.offX*scale : spareWpx/2;
    const offY = spareCalc ? spareCalc.offY*scale : (centerLayout ? spareHpx/2 : spareHpx);
    spareL = spareCalc ? spareCalc.leftMm : Math.round(offX/scale*10)/10;
    spareR = spareCalc ? spareCalc.rightMm : Math.round((spareWpx-offX)/scale*10)/10;
    spareT = spareCalc ? spareCalc.topMm : Math.round(offY/scale*10)/10;
    spareB = spareCalc ? spareCalc.bottomMm : Math.round((spareHpx-offY)/scale*10)/10;
    const startX = ox+mLR+offX, startY = oy+mKuwaeJ+offY;
    const colX = [0]; for (let c=0;c<cols-1;c++) colX.push(colX[c]+iw+cg[c]);
    const rowY = [0]; for (let r=0;r<rows-1;r++) rowY.push(rowY[r]+ih+rg[r]);
    for (let r=0;r<rows;r++) for (let c=0;c<cols;c++) cells.push({x:startX+colX[c],y:startY+rowY[r],iw,ih});
  }

  const bp = bleed*scale;
  const usableX = ox+mLR, usableY = oy+mKuwaeJ;
  const cellsLeft = cells.length>0 ? cells[0].x : usableX;
  const cellsTop = cells.length>0 ? cells[0].y : usableY;
  const cellsRight = cells.length>0 ? cells[cells.length-1].x+cells[cells.length-1].iw : usableX+uw;
  const cellsBottom = cells.length>0 ? cells[cells.length-1].y+cells[cells.length-1].ih : usableY;

  const mmLabel = (x,y,val) => {
    if (val===0) return null;
    const txt = val+"mm", w = Math.max(32,txt.length*7+8);
    return <g><rect x={x-w/2} y={y-8} width={w} height={15} rx={2} fill="white" fillOpacity={0.9}/><text x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight="600" fill="#92400E">{txt}</text></g>;
  };

  return (
    <div>
      <svg ref={svgRef} width={canvasW} height={canvasH} style={{display:"block",background:"#fff"}}>
        <rect x={0} y={0} width={canvasW} height={canvasH} fill="#fff"/>
        <rect x={ox} y={oy} width={pw} height={ph} fill="#fff" stroke="#E24B4A" strokeWidth={1.5}/>
        {grainLines}
        {mLR>0.5 && <><rect x={ox} y={oy} width={mLR} height={ph} fill="#E24B4A" fillOpacity={0.08}/><rect x={ox+pw-mLR} y={oy} width={mLR} height={ph} fill="#E24B4A" fillOpacity={0.08}/></>}
        {mKuwaeJ>0.5 && <rect x={ox} y={oy} width={pw} height={mKuwaeJ} fill="#94A3B8" fillOpacity={0.15}/>}
        {mKuwae>0.5 && <rect x={ox} y={oy+ph-mKuwae} width={pw} height={mKuwae} fill="#E24B4A" fillOpacity={0.12}/>}
        <rect x={usableX} y={usableY} width={uw} height={uh} fill="none" stroke="#CBD5E1" strokeWidth={0.5} strokeDasharray="4 2"/>
        {cells.length>0 && spareT*scale>1 && <rect x={usableX} y={usableY} width={uw} height={spareT*scale} fill="#F59E0B" fillOpacity={0.15}/>}
        {cells.length>0 && spareB*scale>1 && <rect x={usableX} y={cellsBottom} width={uw} height={spareB*scale} fill="#F59E0B" fillOpacity={0.15}/>}
        {cells.length>0 && spareL*scale>1 && <rect x={usableX} y={cellsTop} width={spareL*scale} height={cellsBottom-cellsTop} fill="#F59E0B" fillOpacity={0.15}/>}
        {cells.length>0 && spareR*scale>1 && <rect x={cellsRight} y={cellsTop} width={spareR*scale} height={cellsBottom-cellsTop} fill="#F59E0B" fillOpacity={0.15}/>}
        {cells.map((c,i) => {
          const fw=c.iw-bp*2, fh=c.ih-bp*2;
          if (art) {
            // 絵柄（仕上がり＋ドブの画像）をコマいっぱいに置き、仕上がり線を重ねる
            const rot = artRotation(art.w, art.h, c.iw, c.ih, artDir);
            const cx = c.x + c.iw / 2, cy = c.y + c.ih / 2, w = rot ? c.ih : c.iw, h = rot ? c.iw : c.ih;
            return <g key={i}>
              <image href={art.url} x={cx - w / 2} y={cy - h / 2} width={w} height={h} preserveAspectRatio="none" transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}/>
              {bleed>0 && <rect x={c.x} y={c.y} width={c.iw} height={c.ih} fill="none" stroke="#94A3B8" strokeWidth={0.4} strokeDasharray="2 1"/>}
              <rect x={c.x+bp} y={c.y+bp} width={Math.max(0,fw)} height={Math.max(0,fh)} fill="none" stroke="#2563EB" strokeWidth={0.6}/>
            </g>;
          }
          return <g key={i}>
            {bleed>0 && <rect x={c.x} y={c.y} width={c.iw} height={c.ih} fill="#E8ECF0" fillOpacity={0.5} stroke="#94A3B8" strokeWidth={0.4} strokeDasharray="2 1"/>}
            {fw>0.5&&fh>0.5 && <rect x={c.x+bp} y={c.y+bp} width={fw} height={fh} fill="#E8ECF0" stroke="#64748B" strokeWidth={0.8}/>}
            {bleed===0 && <rect x={c.x} y={c.y} width={c.iw} height={c.ih} fill="#E8ECF0" stroke="#64748B" strokeWidth={0.8}/>}
          </g>;
        })}
        {cells.length>0 && spareL>0 && mmLabel(usableX+spareL*scale/2, cellsTop+(cellsBottom-cellsTop)/2, spareL)}
        {cells.length>0 && spareR>0 && mmLabel(cellsRight+spareR*scale/2, cellsTop+(cellsBottom-cellsTop)/2, spareR)}
        {cells.length>0 && spareT>0 && mmLabel(usableX+uw/2, usableY+spareT*scale/2, spareT)}
        {cells.length>0 && spareB>0 && mmLabel(usableX+uw/2, cellsBottom+spareB*scale/2, spareB)}
        {mKuwae>4 && <text x={ox+pw/2} y={oy+ph-mKuwae/2} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="#991B1B">クワエ {kuwae}mm</text>}
        {mKuwaeJ>4 && <text x={ox+pw/2} y={oy+mKuwaeJ/2} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="#475569">クワエ尻 {kuwaeJiri}mm</text>}
        {noFit && <text x={ox+pw/2} y={oy+ph/2} textAnchor="middle" dominantBaseline="middle" fontSize={12} fill="#94A3B8">収まりません</text>}
        {showWarning && <g><rect x={0} y={0} width={canvasW} height={28} fill="#FEF2F2"/><rect x={0} y={27} width={canvasW} height={1} fill="#FECACA"/><text x={canvasW/2} y={14} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight="600" fill="#DC2626">⚠ 指定面数が紙に収まりません（最大: 横{maxCols} × 縦{maxRows}）に丸めて表示中</text></g>}
      </svg>
      {cells.length>0 && (
        <div style={{marginTop:8,display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4}}>
          {[["左空き",spareL],["右空き",spareR],["上空き",spareT],["下空き",spareB]].map(([label,val]) => (
            <div key={label} style={{background:val>0?"#FEF3C7":"#F1F5F9",border:`0.5px solid ${val>0?"#FCD34D":"#E2E8F0"}`,borderRadius:4,padding:"3px 6px",textAlign:"center"}}>
              <div style={{fontSize:10,color:val>0?"#92400E":"#94A3B8"}}>{label}</div>
              <div style={{fontWeight:600,fontSize:12,color:val>0?"#78350F":"#94A3B8"}}>{val} mm</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── 複数絵柄プレビュー ────────────────────
function MultiLayoutPreview({ paperW, paperH, multiLayout, kuwae, kuwaeJiri, marginLR, gutterH, gutterV, zoneGap, grain }) {
  const canvasW = 520, canvasH = 280, pad = 12;
  const scale = Math.min((canvasW-pad*2)/paperW, (canvasH-pad*2)/paperH);
  const pw = paperW*scale, ph = paperH*scale;
  const ox = pad+(canvasW-pad*2-pw)/2;
  const oy = pad+(canvasH-pad*2-ph)/2;
  const mK = kuwae*scale, mKJ = kuwaeJiri*scale, mLR = marginLR*scale;
  const usableX = ox+mLR, usableY = oy+mKJ;
  const uw = multiLayout ? multiLayout.usableW*scale : pw-mLR*2;
  const uh = multiLayout ? multiLayout.usableH*scale : ph-mK-mKJ;

  const grainLines = [];
  const gs = 12, gc = "#94A3B8", gm = 3;
  if (grain==="tate") {
    for (let y=oy+gm+gs; y<oy+ph-gm; y+=gs) grainLines.push(<line key={y} x1={ox+gm} y1={y} x2={ox+pw-gm} y2={y} stroke={gc} strokeWidth={0.7} opacity={0.5}/>);
  } else {
    for (let x=ox+gm+gs; x<ox+pw-gm; x+=gs) grainLines.push(<line key={x} x1={x} y1={oy+gm} x2={x} y2={oy+ph-gm} stroke={gc} strokeWidth={0.7} opacity={0.5}/>);
  }

  return (
    <div>
      <svg width={canvasW} height={canvasH} style={{display:"block",background:"#fff"}}>
        <rect x={0} y={0} width={canvasW} height={canvasH} fill="#fff"/>
        <rect x={ox} y={oy} width={pw} height={ph} fill="#fff" stroke="#E24B4A" strokeWidth={1.5}/>
        {grainLines}
        {mLR>0.5 && <><rect x={ox} y={oy} width={mLR} height={ph} fill="#E24B4A" fillOpacity={0.08}/><rect x={ox+pw-mLR} y={oy} width={mLR} height={ph} fill="#E24B4A" fillOpacity={0.08}/></>}
        {mKJ>0.5 && <rect x={ox} y={oy} width={pw} height={mKJ} fill="#94A3B8" fillOpacity={0.15}/>}
        {mK>0.5 && <rect x={ox} y={oy+ph-mK} width={pw} height={mK} fill="#E24B4A" fillOpacity={0.12}/>}
        <rect x={usableX} y={usableY} width={uw} height={uh} fill="none" stroke="#CBD5E1" strokeWidth={0.5} strokeDasharray="4 2"/>
        {multiLayout && multiLayout.zones.map((zone, zi) => {
          const zX = usableX + zone.posX * scale;
          const zY = usableY + zone.posY * scale;
          const zW = zone.zoneW * scale;
          const zH = zone.zoneH * scale;
          const iw = zone.effW * scale, ih = zone.effH * scale;
          const gH = gutterH * scale, gV = gutterV * scale;
          const bp = zone.bleed * scale;
          return (
            <g key={zone.id}>
              <rect x={zX} y={zY} width={zW} height={zH} fill={zone.color.fill} fillOpacity={0.2}/>
              {Array.from({length:zone.rows}).map((_,r) =>
                Array.from({length:zone.cols}).map((_,c) => {
                  const cx = zX + c*(iw+gH);
                  const cy = zY + r*(ih+gV);
                  return <g key={`${r}-${c}`}>
                    {zone.bleed>0 && <rect x={cx} y={cy} width={iw} height={ih} fill={zone.color.fill} fillOpacity={0.4} stroke={zone.color.stroke} strokeWidth={0.4} strokeDasharray="2 1"/>}
                    <rect x={cx+bp} y={cy+bp} width={Math.max(0,iw-bp*2)} height={Math.max(0,ih-bp*2)} fill={zone.color.fill} fillOpacity={0.85} stroke={zone.color.stroke} strokeWidth={0.9}/>
                    {zone.bleed===0 && <rect x={cx} y={cy} width={iw} height={ih} fill={zone.color.fill} fillOpacity={0.85} stroke={zone.color.stroke} strokeWidth={0.9}/>}
                  </g>;
                })
              )}
              <rect x={zX+3} y={zY+3} width={52} height={15} rx={2} fill={zone.color.stroke} fillOpacity={0.9}/>
              <text x={zX+29} y={zY+10} textAnchor="middle" dominantBaseline="middle" fontSize={9} fill="white" fontWeight="700">{zone.name}</text>
            </g>
          );
        })}
        {mK>4 && <text x={ox+pw/2} y={oy+ph-mK/2} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="#991B1B">クワエ {kuwae}mm</text>}
        {mKJ>4 && <text x={ox+pw/2} y={oy+mKJ/2} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="#475569">クワエ尻 {kuwaeJiri}mm</text>}
        {multiLayout && !multiLayout.fits && (() => {
          const finalMinY = Math.min(...multiLayout.zones.map(z => z.posY));
          const finalMaxY = Math.max(...multiLayout.zones.map(z => z.posY + z.zoneH));
          const overTop = finalMinY < 0 ? Math.round(-finalMinY) : 0;
          const overBottom = finalMaxY > multiLayout.usableH ? Math.round(finalMaxY - multiLayout.usableH) : 0;
          const msg = [
            overTop > 0 ? `上に${overTop}mmはみ出しています` : "",
            overBottom > 0 ? `下に${overBottom}mmはみ出しています` : "",
          ].filter(Boolean).join("　");
          return (
            <g>
              <rect x={0} y={0} width={canvasW} height={28} fill="#FEF2F2"/>
              <rect x={0} y={27} width={canvasW} height={1} fill="#FECACA"/>
              <text x={canvasW/2} y={14} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight="600" fill="#DC2626">
                ⚠ {msg || "有効面積を超えています"}
              </text>
            </g>
          );
        })()}
        {multiLayout && multiLayout.fits && (() => {
          // 全ゾーンのboundingBox計算
          const minX = Math.min(...multiLayout.zones.map(z => z.posX));
          const maxX = Math.max(...multiLayout.zones.map(z => z.posX + z.zoneW));
          const minY = Math.min(...multiLayout.zones.map(z => z.posY));
          const maxY = Math.max(...multiLayout.zones.map(z => z.posY + z.zoneH));
          const spL = Math.round(minX * 10) / 10;
          const spR = Math.round((multiLayout.usableW - maxX) * 10) / 10;
          const spT = Math.round(minY * 10) / 10;
          const spB = Math.round((multiLayout.usableH - maxY) * 10) / 10;
          const lx = usableX + minX*scale, rx = usableX + maxX*scale;
          const ty = usableY + minY*scale, by = usableY + maxY*scale;
          const midH = (ty + by) / 2, midW = (lx + rx) / 2;
          const mm = (x,y,val) => { if(val<=0) return null; const t=val+"mm",w=Math.max(32,t.length*7+8); return <g><rect x={x-w/2} y={y-8} width={w} height={15} rx={2} fill="white" fillOpacity={0.92}/><text x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight="600" fill="#92400E">{t}</text></g>; };
          return <g>
            {spL>0 && <rect x={usableX} y={ty} width={spL*scale} height={by-ty} fill="#F59E0B" fillOpacity={0.15}/>}
            {spR>0 && <rect x={rx} y={ty} width={spR*scale} height={by-ty} fill="#F59E0B" fillOpacity={0.15}/>}
            {spT>0 && <rect x={usableX} y={usableY} width={uw} height={spT*scale} fill="#F59E0B" fillOpacity={0.15}/>}
            {spB>0 && <rect x={usableX} y={by} width={uw} height={spB*scale} fill="#F59E0B" fillOpacity={0.15}/>}
            {mm(usableX+spL*scale/2, midH, spL)}
            {mm(rx+spR*scale/2, midH, spR)}
            {mm(midW, usableY+spT*scale/2, spT)}
            {mm(midW, by+spB*scale/2, spB)}
          </g>;
        })()}
      </svg>
      {multiLayout && multiLayout.fits && (() => {
        const minX = Math.min(...multiLayout.zones.map(z => z.posX));
        const maxX = Math.max(...multiLayout.zones.map(z => z.posX + z.zoneW));
        const minY = Math.min(...multiLayout.zones.map(z => z.posY));
        const maxY = Math.max(...multiLayout.zones.map(z => z.posY + z.zoneH));
        const badges = [
          ["左空き", Math.round(minX*10)/10],
          ["右空き", Math.round((multiLayout.usableW-maxX)*10)/10],
          ["上空き", Math.round(minY*10)/10],
          ["下空き", Math.round((multiLayout.usableH-maxY)*10)/10],
        ];
        return (
          <div style={{marginTop:8,display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4}}>
            {badges.map(([label,val]) => (
              <div key={label} style={{background:val>0?"#FEF3C7":"#F1F5F9",border:`0.5px solid ${val>0?"#FCD34D":"#E2E8F0"}`,borderRadius:4,padding:"3px 6px",textAlign:"center"}}>
                <div style={{fontSize:10,color:val>0?"#92400E":"#94A3B8"}}>{label}</div>
                <div style={{fontWeight:600,fontSize:12,color:val>0?"#78350F":"#94A3B8"}}>{val} mm</div>
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );
}

// ── UI部品 ────────────────────────────────
const SLabel = ({c}) => <div style={{fontSize:11,fontWeight:600,color:"#64748B",marginBottom:8,letterSpacing:"0.05em",textTransform:"uppercase"}}>{c}</div>;
const FLabel = ({c}) => <div style={{fontSize:11,color:"#94A3B8",marginBottom:3}}>{c}</div>;
const Card   = ({children,highlight}) => (
  <div style={{background:"#fff",border:highlight?"2px solid #3B82F6":"1px solid #E2E8F0",borderRadius:8,padding:"1rem 1.25rem",position:"relative",boxShadow:"0 1px 3px rgba(0,0,0,0.04)"}}>
    {children}
  </div>
);

// ── インキ試算（特色の作る量） ─────────────────
// 入稿PDFを色ごとに描き分けて「絵柄の割合」を出す。処理はすべてブラウザ内（Worker）で行い、PDFは外部に送らない。
// 解析には MuPDF（WASM版, AGPL-3.0）を使う。PDF.jsはCMYK・特色をRGBに変換して描くため特色を分けられない。
const MUPDF_URL = "https://cdn.jsdelivr.net/npm/mupdf@1.28.6/dist/mupdf.js";
const INK_DPI = 150;
const INK_COEF_DEFAULT = { process: 1.2, spot: 2.0 };
const INK_LOSS_DEFAULT = { fixed: 0, pct: 10 };
const INK_WARN_TEXT = {
  rgb: "RGBのデータが含まれています（簡易的にCMYKへ換算して計算）",
  shade: "グラデーションがあります（特色のグラデーションは代替CMYKとして計算されるため、特色の割合は少なめに出ます）",
  blend: "乗算などの透明効果は「通常」として計算しています",
  indexed: "インデックスカラーの画像が含まれています",
};
const INK_CORE_SRC = String.raw`
// ── インキ割合の解析コア（Worker内で実行。テンプレート文字列は使わないこと） ──
// opts: { bleedMM, dpi, maxPages, prodW, prodH, overrides: [[x,y] or null, ...]（仕上がり左上の位置mm、ページごと） }
function analyzePdf(mupdf, buf, opts) {
  var bleedMM = opts.bleedMM || 0, dpi = opts.dpi || 150, maxPages = opts.maxPages || 2;
  var prodW = opts.prodW || 0, prodH = opts.prodH || 0, overrides = opts.overrides || [];
  var mm2pt = 72 / 25.4;
  var GRAY = mupdf.ColorSpace.DeviceGray, CMYK = mupdf.ColorSpace.DeviceCMYK;
  var PROC = { C: 0, M: 1, Y: 2, K: 3 };
  var ALIAS = { Cyan: "C", Magenta: "M", Yellow: "Y", Black: "K" };
  var doc = mupdf.Document.openDocument(buf, "application/pdf");
  var nPages = doc.countPages();
  var pages = [];

  function namesOf(cs) {
    var n = cs.getName();
    var m = n.match(/^[^(]*\((.*)\)$/);
    var inner = m ? m[1] : n;
    return inner.split(",").slice(1).map(function (s) { return ALIAS[s] || s; });
  }

  for (var pi = 0; pi < Math.min(nPages, maxPages); pi++) {
    var page = doc.loadPage(pi);
    var warn = {};
    var media = page.getBounds("MediaBox");
    var hasTrim = false;
    try { var po = page.getObject(); hasTrim = !po.get("TrimBox").isNull(); } catch (e) { hasTrim = false; }
    var trim = hasTrim ? page.getBounds("TrimBox") : media;
    var vLines = [], hLines = []; // トンボ候補の細い縦線・横線（ページ座標pt）

    // 色一覧
    var inks = [], inkType = {};
    function addInk(n, t) { if (n === "All" || n === "None") return; if (!(n in inkType)) { inks.push(n); inkType[n] = t; } }
    function seen(cs) {
      if (!cs) return;
      var t = cs.getType();
      if (t === "CMYK" || t === "RGB" || t === "BGR") { ["C", "M", "Y", "K"].forEach(function (n) { addInk(n, "process"); }); if (t !== "CMYK") warn.rgb = 1; }
      else if (t === "Gray") addInk("K", "process");
      else if (t === "Separation") namesOf(cs).forEach(function (n) { addInk(n, n in PROC ? "process" : "spot"); });
      else if (t === "Indexed") { warn.indexed = 1; ["C", "M", "Y", "K"].forEach(function (n) { addInk(n, "process"); }); }
      else warn["cs_" + t] = 1;
    }
    function addSeg(x0, y0, x1, y1) {
      var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
      if (dx < 0.3 && dy >= 3 * mm2pt && dy <= 40 * mm2pt) vLines.push((x0 + x1) / 2);
      else if (dy < 0.3 && dx >= 3 * mm2pt && dx <= 40 * mm2pt) hLines.push((y0 + y1) / 2);
    }
    function tx(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
    function collectStroke(p, m) {
      var cur = null, start = null;
      p.walk({
        moveTo: function (x, y) { cur = tx(m, x, y); start = cur; },
        lineTo: function (x, y) { var q = tx(m, x, y); if (cur) addSeg(cur[0], cur[1], q[0], q[1]); cur = q; },
        curveTo: function (a, b, c, d, x, y) { cur = tx(m, x, y); },
        closePath: function () { if (cur && start) addSeg(cur[0], cur[1], start[0], start[1]); cur = start; }
      });
    }
    var ZERO_STROKE = new mupdf.StrokeState({ lineWidth: 0, lineCap: "Butt", lineJoin: "Miter", miterLimit: 10 });
    function collectFill(p, m) {
      // アウトライン化されたトンボ（細長い塗りの矩形）
      var b = p.getBounds(ZERO_STROKE, m), w = b[2] - b[0], h = b[3] - b[1];
      if (w < 1.6 && h >= 3 * mm2pt && h <= 40 * mm2pt) vLines.push((b[0] + b[2]) / 2);
      else if (h < 1.6 && w >= 3 * mm2pt && w <= 40 * mm2pt) hLines.push((b[1] + b[3]) / 2);
    }
    var scanDev = new mupdf.Device({
      fillPath: function (p, e, m, cs) { seen(cs); collectFill(p, m); }, strokePath: function (p, s, m, cs) { seen(cs); collectStroke(p, m); },
      fillText: function (t, m, cs) { seen(cs); }, strokeText: function (t, s, m, cs) { seen(cs); },
      fillImageMask: function (i, m, cs) { seen(cs); }, fillImage: function (i) { seen(i.getColorSpace()); },
      fillShade: function () { warn.shade = 1; ["C", "M", "Y", "K"].forEach(function (n) { addInk(n, "process"); }); }
    });
    page.run(scanDev, mupdf.Matrix.identity); scanDev.close();

    function inkOf(cs, color, ink) {
      if (!cs) return 0;
      var t = cs.getType();
      if (t === "CMYK") return ink in PROC ? color[PROC[ink]] : 0;
      if (t === "Gray") return ink === "K" ? 1 - color[0] : 0;
      if (t === "Separation") {
        var ns = namesOf(cs), v = 0;
        for (var i = 0; i < ns.length; i++) if (ns[i] === ink || ns[i] === "All") v = Math.max(v, color[i]);
        return v;
      }
      if (t === "RGB" || t === "BGR") {
        var r = color[0], g = color[1], b = color[2];
        if (t === "BGR") { var tmp = r; r = b; b = tmp; }
        var k = 1 - Math.max(r, g, b);
        if (ink === "K") return k;
        if (k >= 1) return 0;
        if (ink === "C") return (1 - r - k) / (1 - k);
        if (ink === "M") return (1 - g - k) / (1 - k);
        if (ink === "Y") return (1 - b - k) / (1 - k);
      }
      return 0;
    }
    function imgToInk(image, ink) {
      var pm = image.toPixmap();
      var w = pm.getWidth(), h = pm.getHeight(), n = pm.getNumberOfComponents(), a = pm.getAlpha(), st = pm.getStride();
      var pcs = pm.getColorSpace();
      var nc = n - a;
      var out = new mupdf.Pixmap(GRAY, [0, 0, w, h], false);
      var ost = out.getStride();
      // WASMのメモリが増えるとビューが無効になるので、確保が済んでから取得する
      var src = pm.getPixels(), dst = out.getPixels();
      var col = new Array(nc);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var o = y * st + x * n;
        for (var c = 0; c < nc; c++) col[c] = src[o + c] / 255;
        dst[y * ost + x] = Math.round(255 * (1 - inkOf(pcs, col, ink)));
      }
      var mask = image.getMask();
      return mask ? new mupdf.Image(out, mask) : new mupdf.Image(out);
    }

    // 仕上がり位置の決め方（優先順）
    //  1. 手動指定（プレビューで動かした位置）
    //  2. PDFの仕上がり指定（TrimBox）が製品サイズと同じ
    //  3. トンボ検出：細い縦線・横線のうち、製品サイズとちょうど同じ間隔で並ぶ組
    //  4. 見つからなければ用紙の中央に仮置き（要確認）
    var tW = (trim[2] - trim[0]) / mm2pt, tH = (trim[3] - trim[1]) / mm2pt;
    var source = hasTrim ? "trimbox" : "media";
    function near(a, b) { return Math.abs(a - b) <= 1; }
    function pairs(vals, len) {
      // 0.25pt単位でまとめて本数を数え、間隔がlen（±0.5mm）の組で本数が最大のものを返す
      var cnt = {};
      vals.forEach(function (v) { var k = Math.round(v * 4) / 4; cnt[k] = (cnt[k] || 0) + 1; });
      var keys = Object.keys(cnt).map(Number).sort(function (a, b) { return a - b; });
      var best = null;
      for (var i = 0; i < keys.length; i++) for (var j = i + 1; j < keys.length; j++) {
        var d = keys[j] - keys[i];
        if (Math.abs(d - len) <= 0.5 * mm2pt) { var sc2 = cnt[keys[i]] + cnt[keys[j]]; if (!best || sc2 > best.score) best = { a: keys[i], b: keys[j], score: sc2 }; }
      }
      return best;
    }
    if (prodW > 0 && prodH > 0) {
      var ov = overrides[pi];
      var mw = (media[2] - media[0]) / mm2pt, mh = (media[3] - media[1]) / mm2pt;
      var pw = prodW, ph = prodH;
      if ((mw > mh) !== (pw > ph)) { var sw = pw; pw = ph; ph = sw; } // 用紙の向きに合わせる
      if (ov) {
        source = "manual";
        trim = [media[0] + ov[0] * mm2pt, media[1] + ov[1] * mm2pt, media[0] + (ov[0] + ov[2]) * mm2pt, media[1] + (ov[1] + ov[3]) * mm2pt];
      } else if (hasTrim && ((near(tW, prodW) && near(tH, prodH)) || (near(tW, prodH) && near(tH, prodW)))) {
        source = "trimbox";
      } else {
        var found = null;
        [[prodW, prodH], [prodH, prodW]].forEach(function (o) {
          var px2 = pairs(vLines, o[0] * mm2pt), py2 = pairs(hLines, o[1] * mm2pt);
          if (px2 && py2 && px2.score >= 2 && py2.score >= 2 && (!found || px2.score + py2.score > found.score)) found = { r: [px2.a, py2.a, px2.b, py2.b], score: px2.score + py2.score };
        });
        if (found) { trim = found.r; source = "tombo"; }
        else if (tW > pw + 1 || tH > ph + 1 || !hasTrim) {
          var cx = (trim[0] + trim[2]) / 2, cy = (trim[1] + trim[3]) / 2;
          var hw = Math.min(tW, pw) * mm2pt / 2, hh = Math.min(tH, ph) * mm2pt / 2;
          trim = [cx - hw, cy - hh, cx + hw, cy + hh];
          source = "center";
        }
      }
    }
    var bl = bleedMM * mm2pt;
    // 用紙（MediaBox）からはみ出す部分は白（インキなし）として数える
    var area = [trim[0] - bl, trim[1] - bl, trim[2] + bl, trim[3] + bl];
    var sc = dpi / 72, mtx = mupdf.Matrix.scale(sc, sc);
    var bbox = area.map(function (v) { return Math.round(v * sc); });

    var acc = null; // 1色換算用：全色の濃さを画素ごとに合計
    var seps = {};   // 色ごとの1丁の版（0〜255＝インキの濃さ）。面付け後の版画像を作るのに使う
    function measure(ink) {
      var pix = new mupdf.Pixmap(GRAY, bbox, false); pix.clear(255);
      var draw = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
      function g(cs, c) { return [1 - inkOf(cs, c, ink)]; }
      var proxy = new mupdf.Device({
        fillPath: function (p, e, m, cs, c, a) { draw.fillPath(p, e, m, GRAY, g(cs, c), a); },
        strokePath: function (p, s, m, cs, c, a) { draw.strokePath(p, s, m, GRAY, g(cs, c), a); },
        fillText: function (t, m, cs, c, a) { draw.fillText(t, m, GRAY, g(cs, c), a); },
        strokeText: function (t, s, m, cs, c, a) { draw.strokeText(t, s, m, GRAY, g(cs, c), a); },
        fillImageMask: function (i, m, cs, c, a) { draw.fillImageMask(i, m, GRAY, g(cs, c), a); },
        fillImage: function (i, m, a) { draw.fillImage(imgToInk(i, ink), m, a); },
        fillShade: function (s, m, a) {
          // グラデーションはCMYKで描いてから該当の版を抜き出す（特色のグラデーションは代替CMYK扱い）
          var tmp = new mupdf.Pixmap(CMYK, bbox, true); tmp.clear(0);
          var d2 = new mupdf.DrawDevice(mupdf.Matrix.identity, tmp); d2.fillShade(s, m, 1); d2.close();
          var gi = imgToInk(new mupdf.Image(tmp), ink);
          draw.fillImage(gi, [bbox[2] - bbox[0], 0, 0, bbox[3] - bbox[1], bbox[0], bbox[1]], a);
        },
        clipPath: function (p, e, m) { draw.clipPath(p, e, m); },
        clipStrokePath: function (p, s, m) { draw.clipStrokePath(p, s, m); },
        clipText: function (t, m) { draw.clipText(t, m); },
        clipStrokeText: function (t, s, m) { draw.clipStrokeText(t, s, m); },
        clipImageMask: function (i, m) { draw.clipImageMask(i, m); },
        popClip: function () { draw.popClip(); },
        beginMask: function (r, l, cs, c) { draw.beginMask(r, l, GRAY, [0]); },
        endMask: function () { draw.endMask(); },
        beginGroup: function (r, cs, i, k, b, a) { if (b !== "Normal") warn.blend = 1; draw.beginGroup(r, GRAY, i, k, "Normal", a); },
        endGroup: function () { draw.endGroup(); },
        beginTile: function (r, v, xs, ys, m, id, did) { return draw.beginTile(r, v, xs, ys, m, id, did); },
        endTile: function () { draw.endTile(); }
      });
      page.run(proxy, mtx); proxy.close(); draw.close();
      var px = pix.getPixels(), s = 0;
      if (!acc) acc = new Uint16Array(px.length);
      var sep = new Uint8Array(px.length);
      for (var i = 0; i < px.length; i++) { var d = 255 - px[i]; s += d; sep[i] = d; acc[i] = Math.min(255, acc[i] + d); }
      seps[ink] = sep;
      return s / (px.length * 255);
    }

    var pt2mm = 25.4 / 72;
    // プレビュー用の縮小画像（用紙全体）
    var ts = Math.min(1, 640 / Math.max(media[2] - media[0], media[3] - media[1]));
    var thumbPix = page.toPixmap(mupdf.Matrix.scale(ts, ts), mupdf.ColorSpace.DeviceRGB, false, true, "View", "MediaBox");
    var thumb = thumbPix.asPNG().slice();
    // 面付けプレビュー用の絵柄画像（仕上がり＋ドブの範囲、見た目どおりの色）
    var artRect = [trim[0] - bl, trim[1] - bl, trim[2] + bl, trim[3] + bl];
    var as = Math.min(4, 900 / Math.max(artRect[2] - artRect[0], artRect[3] - artRect[1]));
    var artPix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, artRect.map(function (v) { return Math.round(v * as); }), false);
    artPix.clear(255);
    var artDev = new mupdf.DrawDevice(mupdf.Matrix.identity, artPix);
    page.run(artDev, mupdf.Matrix.scale(as, as)); artDev.close();
    var art = artPix.asPNG().slice();
    var res = inks.map(function (n) { return { name: n, type: inkType[n], ratio: measure(n) }; });
    res.sort(function (a, b) { return (a.type === b.type ? 0 : a.type === "spot" ? -1 : 1); });
    var solo = 0;
    if (acc) { for (var j = 0; j < acc.length; j++) solo += acc[j]; solo = solo / (acc.length * 255); }
    pages.push({
      index: pi,
      hasTrim: hasTrim,
      trimW: tW, trimH: tH, solo: solo, source: source, thumb: thumb,
      art: art, artW: (artRect[2] - artRect[0]) * pt2mm, artH: (artRect[3] - artRect[1]) * pt2mm,
      mediaW: (media[2] - media[0]) * pt2mm, mediaH: (media[3] - media[1]) * pt2mm,
      trimRect: [(trim[0] - media[0]) * pt2mm, (trim[1] - media[1]) * pt2mm, (trim[2] - trim[0]) * pt2mm, (trim[3] - trim[1]) * pt2mm],
      areaW: (area[2] - area[0]) * pt2mm, areaH: (area[3] - area[1]) * pt2mm,
      inks: res,
      seps: seps, sepW: bbox[2] - bbox[0], sepH: bbox[3] - bbox[1],
      warnings: Object.keys(warn)
    });
  }
  return { nPages: nPages, pages: pages };
}
`;

const lsGet = (key, def) => { try { const v = localStorage.getItem(key); return v ? { ...def, ...JSON.parse(v) } : def; } catch (e) { return def; } };
const lsSet = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} };

let inkWorker = null, inkWorkerSeq = 0, inkReady = null;
const inkPending = {};
function getInkWorker() {
  if (inkWorker) return inkWorker;
  const src = 'import * as mupdf from "' + MUPDF_URL + '";\n' + INK_CORE_SRC +
    '\nself.onmessage = function (e) { var d = e.data; try { self.postMessage({ id: d.id, ok: true, result: analyzePdf(mupdf, new Uint8Array(d.buf), d.opts) }); } catch (err) { self.postMessage({ id: d.id, ok: false, error: String((err && err.message) || err) }); } };' +
    '\nself.postMessage({ ready: true });';
  // MuPDFの読み込みが終わる前に送ったメッセージは捨てられるため、ready を受けてから送る
  let readyResolve;
  inkReady = new Promise(r => { readyResolve = r; });
  inkWorker = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })), { type: "module" });
  inkWorker.onmessage = (e) => {
    if (e.data.ready) { readyResolve(); return; }
    const p = inkPending[e.data.id]; if (!p) return; delete inkPending[e.data.id]; e.data.ok ? p.resolve(e.data.result) : p.reject(new Error(e.data.error));
  };
  inkWorker.onerror = (e) => {
    Object.keys(inkPending).forEach(id => { inkPending[id].reject(new Error("解析エンジン（MuPDF）を読み込めませんでした。ネット接続を確認してください。")); delete inkPending[id]; });
    inkWorker = null; e.preventDefault && e.preventDefault();
  };
  return inkWorker;
}
function analyzeInkPdf(buf, opts) {
  return new Promise((resolve, reject) => {
    const id = ++inkWorkerSeq; inkPending[id] = { resolve, reject };
    const copy = buf.slice(0);
    const w = getInkWorker();
    inkReady.then(() => w.postMessage({ id, buf: copy, opts: { dpi: INK_DPI, maxPages: 2, ...opts } }, [copy]));
  });
}

// 仕上がり位置のプレビュー：PDFの縮小画像に仕上がり枠（青）とドブ（破線）を重ね、ドラッグで位置を直せる
const INK_SOURCE_TEXT = { trimbox: "PDFの仕上がり指定", tombo: "トンボから検出", manual: "手動で調整", center: "⚠ トンボが見つからないため中央に仮置き", media: "用紙全体" };
function InkPagePreview({ side, page, bleed, onMove, onReset }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([page.thumb], { type: "image/png" })), [page.thumb]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const [drag, setDrag] = useState(null); // {sx, sy, x0, y0, dx, dy}
  const svgRef = useRef(null);
  const [x0, y0, w, h] = page.trimRect;
  const dx = drag ? drag.dx : 0, dy = drag ? drag.dy : 0;
  const tx = x0 + dx, ty = y0 + dy;
  const mmPerPx = () => { const r = svgRef.current.getBoundingClientRect(); return page.mediaW / r.width; };
  const down = e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrag({ sx: e.clientX, sy: e.clientY, dx: 0, dy: 0 }); };
  const move = e => { if (!drag) return; const k = mmPerPx(); setDrag(d => ({ ...d, dx: (e.clientX - d.sx) * k, dy: (e.clientY - d.sy) * k })); };
  const up = () => { if (!drag) return; const d = drag; setDrag(null); if (Math.abs(d.dx) > 0.05 || Math.abs(d.dy) > 0.05) onMove([Math.round((x0 + d.dx) * 10) / 10, Math.round((y0 + d.dy) * 10) / 10, w, h]); };
  const nudge = (ddx, ddy) => onMove([Math.round((x0 + ddx) * 10) / 10, Math.round((y0 + ddy) * 10) / 10, w, h]);
  const warnSrc = page.source === "center";
  const btn = { fontSize: 11, width: 24, height: 22, border: "1px solid #E2E8F0", borderRadius: 4, background: "#fff", color: "#475569", cursor: "pointer", padding: 0 };
  return (
    <div style={{ border: `1px solid ${warnSrc ? "#FCD34D" : "#E2E8F0"}`, background: warnSrc ? "#FFFBEB" : "#F8FAFC", borderRadius: 8, padding: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: "#475569" }}>{side}面　<span style={{ fontWeight: 400, color: warnSrc ? "#B45309" : "#64748B" }}>{INK_SOURCE_TEXT[page.source] || ""}</span></span>
        {page.source === "manual" && <button onClick={onReset} style={{ fontSize: 10, padding: "1px 6px", border: "1px solid #E2E8F0", borderRadius: 4, background: "#fff", color: "#64748B", cursor: "pointer" }}>自動に戻す</button>}
      </div>
      <div style={{ position: "relative", lineHeight: 0, width: `min(100%, ${Math.round(260 * page.mediaW / page.mediaH)}px)`, margin: "0 auto" }}>
        <img src={url} alt="" style={{ width: "100%", display: "block", border: "1px solid #CBD5E1" }} draggable={false} />
        <svg ref={svgRef} viewBox={`0 0 ${page.mediaW} ${page.mediaH}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
          onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <path fillRule="evenodd" fill="rgba(15,23,42,0.35)" d={`M0 0H${page.mediaW}V${page.mediaH}H0Z M${tx - bleed} ${ty - bleed}h${w + bleed * 2}v${h + bleed * 2}h${-(w + bleed * 2)}Z`} pointerEvents="none" />
          {bleed > 0 && <rect x={tx - bleed} y={ty - bleed} width={w + bleed * 2} height={h + bleed * 2} fill="none" stroke="#3B82F6" strokeWidth={0.6} strokeDasharray="2 1.5" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
          <rect x={tx} y={ty} width={w} height={h} fill="rgba(59,130,246,0.06)" stroke="#2563EB" strokeWidth={1.5} vectorEffect="non-scaling-stroke" style={{ cursor: drag ? "grabbing" : "grab" }} onPointerDown={down} />
        </svg>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 6, fontSize: 10, color: "#94A3B8" }}>
        <span style={{ flex: 1 }}>青枠＝仕上がり（ドラッグで移動）　左 {tx.toFixed(1)} / 上 {ty.toFixed(1)}mm</span>
        <button style={btn} onClick={() => nudge(-0.5, 0)} title="左へ0.5mm">←</button>
        <button style={btn} onClick={() => nudge(0, -0.5)} title="上へ0.5mm">↑</button>
        <button style={btn} onClick={() => nudge(0, 0.5)} title="下へ0.5mm">↓</button>
        <button style={btn} onClick={() => nudge(0.5, 0)} title="右へ0.5mm">→</button>
      </div>
    </div>
  );
}

function InkDrop({ label, slot, onFile, onClear }) {
  const [over, setOver] = useState(false);
  const ref = useRef(null);
  const pick = (f) => { if (f) onFile(f); };
  return (
    <div
      onDragOver={e => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
      onClick={() => !slot && ref.current && ref.current.click()}
      style={{ border: `2px dashed ${over ? "#3B82F6" : "#CBD5E1"}`, background: over ? "#EFF6FF" : "#F8FAFC", borderRadius: 8, padding: "10px 12px", cursor: slot ? "default" : "pointer", minHeight: 58 }}>
      <input ref={ref} type="file" accept="application/pdf,.pdf" style={{ display: "none" }} onChange={e => { pick(e.target.files[0]); e.target.value = ""; }} />
      <div style={{ fontSize: 11, fontWeight: 600, color: "#475569", marginBottom: 4 }}>{label}</div>
      {!slot && <div style={{ fontSize: 12, color: "#94A3B8" }}>PDFをドロップ、またはクリックして選択</div>}
      {slot && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ fontSize: 12, color: "#1E293B", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {slot.name}
            <span style={{ marginLeft: 6, fontSize: 11, color: slot.error ? "#DC2626" : "#64748B" }}>{slot.loading ? "解析中…" : slot.error ? "エラー" : slot.note || ""}</span>
          </div>
          {onClear && <button onClick={e => { e.stopPropagation(); onClear(); }} style={{ fontSize: 11, padding: "2px 8px", border: "1px solid #E2E8F0", borderRadius: 5, background: "#fff", color: "#64748B", cursor: "pointer" }}>解除</button>}
        </div>
      )}
    </div>
  );
}

// 入稿PDFの状態（App全体で共有：面付けプレビュー・インキ試算の両方で使う）
function usePngUrl(bytes) {
  const url = useMemo(() => (bytes ? URL.createObjectURL(new Blob([bytes], { type: "image/png" })) : null), [bytes]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}
function useInkPdf({ bleed, designW, designH }) {
  const [files, setFiles] = useState({ front: null, back: null }); // {name, buf, ov, result, error, loading}
  // ov：ページごとの手動の仕上がり位置 [x, y, w, h]（mm、用紙の左上から）
  const run = (key, name, buf, ov = []) => {
    const token = {};
    setFiles(f => ({ ...f, [key]: { ...(f[key] && f[key].buf === buf ? f[key] : {}), name, buf, ov, token, loading: true, error: null } }));
    analyzeInkPdf(buf, { bleedMM: bleed, prodW: designW, prodH: designH, overrides: ov })
      .then(result => setFiles(f => (f[key] && f[key].token === token ? { ...f, [key]: { name, buf, ov, result } } : f)))
      .catch(err => setFiles(f => (f[key] && f[key].token === token ? { ...f, [key]: { name, buf, ov, error: err.message } } : f)));
  };
  const setOverride = (key, idx, rect) => { const s = files[key]; if (!s || !s.buf) return; const ov = [...(s.ov || [])]; ov[idx] = rect; run(key, s.name, s.buf, ov); };
  const onFile = (key) => (file) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") { setFiles(f => ({ ...f, [key]: { name: file.name, error: "PDFファイルを選んでください" } })); return; }
    file.arrayBuffer().then(buf => run(key, file.name, buf));
  };
  const clearFile = (key) => setFiles(f => ({ ...f, [key]: null }));
  // ドブ・製品サイズが変わったら計測範囲が変わるので解析し直す（製品サイズが変わったら手動の位置は捨てる）
  const rangeKey = `${bleed}|${designW}|${designH}`;
  const sizeKey = `${designW}|${designH}`;
  const rangeRef = useRef(rangeKey), sizeRef = useRef(sizeKey);
  useEffect(() => {
    if (rangeRef.current === rangeKey) return;
    rangeRef.current = rangeKey;
    const sizeChanged = sizeRef.current !== sizeKey; sizeRef.current = sizeKey;
    const t = setTimeout(() => { ["front", "back"].forEach(k => { const s = files[k]; if (s && s.buf) run(k, s.name, s.buf, sizeChanged ? [] : s.ov || []); }); }, 400);
    return () => clearTimeout(t);
  }, [rangeKey]);

  // 面の割り当て：表PDFが2ページで裏が未指定なら、2ページ目を裏面として使う
  const frontPage = files.front && files.front.result ? files.front.result.pages[0] : null;
  let backPage = files.back && files.back.result ? files.back.result.pages[0] : null;
  let backFromFront = false;
  if (!files.back && files.front && files.front.result && files.front.result.pages[1]) { backPage = files.front.result.pages[1]; backFromFront = true; }
  const sides = [["表", frontPage], ["裏", backPage]].filter(([, p]) => p);
  // 面 → どのファイルの何ページ目か
  const sideSrc = { 表: ["front", 0], 裏: backFromFront ? ["front", 1] : ["back", 0] };
  const frontArt = usePngUrl(frontPage && frontPage.art), backArt = usePngUrl(backPage && backPage.art);
  const arts = {};
  if (frontPage && frontArt) arts["表"] = { url: frontArt, w: frontPage.artW, h: frontPage.artH };
  if (backPage && backArt) arts["裏"] = { url: backArt, w: backPage.artW, h: backPage.artH };
  const loading = !!((files.front && files.front.loading) || (files.back && files.back.loading));
  return { files, onFile, clearFile, setOverride, sides, sideSrc, backFromFront, arts, loading };
}

// 左の入力欄：入稿PDF（絵柄）の取り込みと仕上がり位置の確認
function InkSourceCard({ ink, bleed }) {
  const { files, onFile, clearFile, setOverride, sides, sideSrc, backFromFront, loading } = ink;
  return (
    <Card>
      <SLabel c="入稿PDF（絵柄）" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
        <InkDrop label="表面" slot={files.front && { ...files.front, note: files.front.result ? `${files.front.result.nPages}p` : "" }} onFile={onFile("front")} onClear={() => clearFile("front")} />
        <InkDrop label="裏面（両面のとき）" slot={files.back || (backFromFront ? { name: "表面PDFの2ページ目", note: "" } : null)} onFile={onFile("back")} onClear={files.back ? () => clearFile("back") : null} />
      </div>
      {["front", "back"].map(k => files[k] && files[k].error && <div key={k} style={{ fontSize: 12, color: "#DC2626", marginBottom: 6 }}>⚠ {k === "front" ? "表面" : "裏面"}：{files[k].error}</div>)}
      {loading && <div style={{ fontSize: 11, color: "#64748B", marginBottom: 6 }}>解析中…（初回は解析エンジンの読み込みに数秒かかります）</div>}
      {sides.length === 0 && !loading && <div style={{ fontSize: 11, color: "#94A3B8", lineHeight: 1.6 }}>1丁分のPDFを入れると、面付けプレビューに絵柄が入り、インキ試算にも使われます。PDFはこのパソコンの中だけで処理します。</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {sides.map(([side, p]) => (
          <InkPagePreview key={side} side={side} page={p} bleed={bleed}
            onMove={rect => setOverride(sideSrc[side][0], sideSrc[side][1], rect)}
            onReset={() => setOverride(sideSrc[side][0], sideSrc[side][1], null)} />
        ))}
      </div>
    </Card>
  );
}

// 絵柄の回転：絵柄とコマの縦横が違うときだけ90°回す（dir: "cw" 右回り / "ccw" 左回り）
function artRotation(artW, artH, cellW, cellH, dir) {
  if (Math.abs(artW - artH) < 0.5 || Math.abs(cellW - cellH) < 0.5) return 0;
  return (artW > artH) === (cellW > cellH) ? 0 : (dir === "ccw" ? -90 : 90);
}

function InkPanel({ ink, designW, designH, bleed, faces, copies, paperW, paperH, onApplySize }) {
  const { sides } = ink;
  const [spareMode, setSpareMode] = useState("pct");
  const [spareVal, setSpareVal] = useState(5);
  const [coef, setCoef] = useState(() => lsGet("meiwa-ink-coef", {}));
  const [loss, setLoss] = useState(() => lsGet("meiwa-ink-loss", INK_LOSS_DEFAULT));
  const [showCmyk, setShowCmyk] = useState(false);
  const [solo, setSolo] = useState(false);        // 特色1色として計算（データの色に関係なく濃さで計算）
  const [soloName, setSoloName] = useState("特色");
  useEffect(() => lsSet("meiwa-ink-coef", coef), [coef]);
  useEffect(() => lsSet("meiwa-ink-loss", loss), [loss]);

  // 枚数
  const need = faces > 0 ? Math.ceil(copies / faces) : 0;
  const spareSheets = spareMode === "sheets" ? Math.max(0, Math.round(spareVal)) : Math.ceil(need * Math.max(0, spareVal) / 100);
  const sheets = need + spareSheets;
  const oneW = designW + bleed * 2, oneH = designH + bleed * 2;
  const oneM2 = oneW * oneH / 1e6;
  const sheetFactor = paperW > 0 && paperH > 0 ? oneW * oneH * faces / (paperW * paperH) : 0;

  // 色ごとに集計
  const rows = [];
  const byName = {};
  sides.forEach(([side, p]) => p.inks.forEach(ink => {
    if (!byName[ink.name]) { byName[ink.name] = { name: ink.name, type: ink.type, ratio: {} }; rows.push(byName[ink.name]); }
    byName[ink.name].ratio[side] = ink.ratio;
  }));
  rows.sort((a, b) => (a.type === b.type ? 0 : a.type === "spot" ? -1 : 1));
  // 特色1色モード：全色の濃さを合計（100%で頭打ち）した値を1つの特色として扱う
  const soloRow = { name: soloName || "特色", type: "spot", ratio: {}, solo: true };
  sides.forEach(([side, p]) => { soloRow.ratio[side] = p.solo; });
  const coefOf = (r) => (coef[r.name] != null ? coef[r.name] : INK_COEF_DEFAULT[r.type]);
  const usage = (r, side) => (r.ratio[side] != null ? oneM2 * r.ratio[side] * faces * sheets * coefOf(r) : null);
  const total = (r) => sides.reduce((s, [side]) => s + (usage(r, side) || 0), 0);
  const make = (r) => { const t = total(r); return t + loss.fixed + t * loss.pct / 100; };
  const spotRows = solo ? [soloRow] : rows.filter(r => r.type === "spot");
  const procRows = solo ? rows : rows.filter(r => r.type !== "spot");

  // サイズ照合・注意
  const notes = [];
  sides.forEach(([side, p]) => {
    if (p.source === "center") notes.push({ side, text: "トンボが見つかりませんでした。プレビューの青枠を仕上がり位置に合わせてください" });
    if (p.source !== "trimbox" && p.source !== "media") { p.warnings.forEach(w => notes.push({ side, text: INK_WARN_TEXT[w] || w })); return; }
    if (!p.hasTrim) notes.push({ side, text: "仕上がり（TrimBox）の指定がないため、PDFの用紙全体を仕上がりとして計算しています" });
    const tw = Math.round(p.trimW * 10) / 10, th = Math.round(p.trimH * 10) / 10;
    const same = (Math.abs(tw - designW) <= 0.5 && Math.abs(th - designH) <= 0.5) || (Math.abs(tw - designH) <= 0.5 && Math.abs(th - designW) <= 0.5);
    if (!same) notes.push({ side, text: `PDFの仕上がり ${tw}×${th}mm と製品サイズ ${designW}×${designH}mm が違います`, apply: [tw, th] });
    p.warnings.forEach(w => notes.push({ side, text: INK_WARN_TEXT[w] || w }));
  });

  const g = (v) => (v == null ? "―" : v >= 1000 ? `${(v / 1000).toFixed(2)} kg` : `${Math.round(v).toLocaleString()} g`);
  const pct = (v) => (v == null ? "―" : `${(v * 100).toFixed(1)}%`);
  const th = { textAlign: "right", color: "#94A3B8", fontWeight: 400, padding: "0 0 6px 8px", borderBottom: "1px solid #F1F5F9", whiteSpace: "nowrap" };
  const td = { textAlign: "right", padding: "6px 0 6px 8px", borderBottom: "1px solid #F8FAFC", whiteSpace: "nowrap" };
  const numIn = (val, on, step = 0.1, w = 64) => <input type="number" min={0} step={step} value={val} onChange={e => on(Math.max(0, Number(e.target.value)))} className="imp-input" style={{ width: w, padding: "3px 6px", fontSize: 12, textAlign: "right" }} />;
  const loading = ink.loading;

  const renderRow = (r, dim) => (
    <tr key={r.name} style={{ color: dim ? "#64748B" : "#1E293B" }}>
      <td style={{ ...td, textAlign: "left", paddingLeft: 0, fontWeight: r.type === "spot" ? 600 : 400 }}>
        {r.type === "spot" ? r.name : { C: "C（シアン）", M: "M（マゼンタ）", Y: "Y（イエロー）", K: "K（スミ）" }[r.name] || r.name}
      </td>
      {sides.map(([side]) => (
        <td key={side} style={td}>{pct(r.ratio[side])}<div style={{ fontSize: 10, color: "#94A3B8" }}>{r.ratio[side] != null ? `紙全体 ${(r.ratio[side] * sheetFactor * 100).toFixed(1)}%` : ""}</div></td>
      ))}
      <td style={td}>{numIn(coefOf(r), v => setCoef(c => ({ ...c, [r.name]: v })))}</td>
      {sides.length > 1 && sides.map(([side]) => <td key={side} style={td}>{g(usage(r, side))}</td>)}
      <td style={{ ...td, fontWeight: 600 }}>{g(total(r))}</td>
      <td style={{ ...td, fontWeight: 700, color: r.type === "spot" && !dim ? "#1D4ED8" : "#CBD5E1" }}>{r.type === "spot" && !dim ? g(make(r)) : "―"}</td>
    </tr>
  );

  return (
    <Card>
      <SLabel c="インキ試算（特色の作る量）" />
      <div style={{ fontSize: 11, color: "#92400E", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 6, padding: "6px 10px", marginBottom: 10, lineHeight: 1.6 }}>
        数字は目安です。係数（ベタ100%で1㎡あたり何gのインキが乗るか）は仮の初期値なので、実績と比べて直していく前提です。PDFはこのパソコンの中だけで処理し、外部には送信しません。
      </div>

      {sides.length === 0 && <div style={{ fontSize: 12, color: "#64748B", background: "#F8FAFC", borderRadius: 6, padding: "8px 10px", marginBottom: 10 }}>左の「入稿PDF（絵柄）」にPDFを入れると計算します。</div>}

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 14, marginBottom: 10 }}>
        <div>
          <FLabel c="予備（ヤレ）" />
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <label style={{ ...rbStyleInk(spareMode === "pct") }} onClick={() => setSpareMode("pct")}>%</label>
            <label style={{ ...rbStyleInk(spareMode === "sheets") }} onClick={() => setSpareMode("sheets")}>枚</label>
            {numIn(spareVal, setSpareVal, spareMode === "pct" ? 0.5 : 10, 80)}
            <span style={{ fontSize: 12, color: "#64748B" }}>{spareMode === "pct" ? "%" : "枚"}</span>
          </div>
        </div>
        <div>
          <FLabel c="ロス（作る量に上乗せ）" />
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {numIn(loss.fixed, v => setLoss(l => ({ ...l, fixed: v })), 50, 80)}<span style={{ fontSize: 12, color: "#64748B" }}>g ＋</span>
            {numIn(loss.pct, v => setLoss(l => ({ ...l, pct: v })), 1, 64)}<span style={{ fontSize: 12, color: "#64748B" }}>%</span>
          </div>
        </div>
      </div>

      <div style={{ fontSize: 12, color: "#475569", background: "#F8FAFC", borderRadius: 6, padding: "6px 10px", marginBottom: 10 }}>
        1丁 {oneW}×{oneH}mm（仕上がり＋ドブ） × {faces}面 × 通し {sheets.toLocaleString()}枚
        <span style={{ color: "#94A3B8" }}>（必要 {need.toLocaleString()} ＋ 予備 {spareSheets.toLocaleString()}）</span>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 10, padding: "8px 10px", border: `1.5px solid ${solo ? "#93C5FD" : "#E2E8F0"}`, background: solo ? "#EFF6FF" : "#fff", borderRadius: 6 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#1E293B", cursor: "pointer", fontWeight: 600 }}>
          <input type="checkbox" checked={solo} onChange={e => setSolo(e.target.checked)} style={{ width: 14, height: 14 }} />
          特色1色として計算
        </label>
        {solo && <>
          <span style={{ fontSize: 12, color: "#64748B" }}>特色名</span>
          <input value={soloName} onChange={e => setSoloName(e.target.value)} className="imp-input" style={{ width: 140, padding: "3px 6px", fontSize: 12 }} placeholder="例：DIC 156" />
        </>}
        <span style={{ fontSize: 10, color: "#94A3B8" }}>データが黒などで作られた1色ものの仕事用。データの色に関係なく、全部の色を合計した濃さ（100%で頭打ち）を特色の割合にします</span>
      </div>

      {loading && <div style={{ fontSize: 12, color: "#64748B", padding: "8px 0" }}>解析中…（初回は解析エンジンの読み込みに数秒かかります）</div>}

      {notes.map((n, i) => (
        <div key={i} style={{ fontSize: 11, color: n.info ? "#64748B" : "#B45309", marginBottom: 4, display: "flex", alignItems: "center", gap: 8 }}>
          <span>{n.info ? "ℹ " : "⚠ "}{sides.length > 1 ? `${n.side}面：` : ""}{n.text}</span>
          {n.apply && <button onClick={() => onApplySize(n.apply[0], n.apply[1])} style={{ fontSize: 11, padding: "2px 8px", border: "1.5px solid #93C5FD", borderRadius: 5, background: "#EFF6FF", color: "#1D4ED8", cursor: "pointer" }}>製品サイズに反映</button>}
        </div>
      ))}

      {sides.length > 0 && faces > 0 && (
        <>
          <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", marginTop: 6 }}>
            <thead><tr>
              <th style={{ ...th, textAlign: "left", paddingLeft: 0 }}>色</th>
              {sides.map(([side]) => <th key={side} style={th}>割合{sides.length > 1 ? `（${side}）` : ""}</th>)}
              <th style={th}>係数 g/㎡</th>
              {sides.length > 1 && sides.map(([side]) => <th key={side} style={th}>使用量（{side}）</th>)}
              <th style={th}>使用量{sides.length > 1 ? "（合計）" : ""}</th>
              <th style={th}>作る量</th>
            </tr></thead>
            <tbody>
              {spotRows.length === 0 && <tr><td colSpan={9} style={{ ...td, textAlign: "left", color: "#94A3B8" }}>特色は見つかりませんでした（CMYKのみのデータです）</td></tr>}
              {spotRows.map(r => renderRow(r, false))}
              {procRows.length > 0 && (
                <tr><td colSpan={9} style={{ padding: "8px 0 4px" }}>
                  <button onClick={() => setShowCmyk(s => !s)} style={{ fontSize: 11, padding: "2px 8px", border: "1px solid #E2E8F0", borderRadius: 5, background: "#fff", color: "#64748B", cursor: "pointer" }}>
                    {showCmyk ? "▾" : "▸"} {solo ? "データの色（参考）" : "CMYK（参考）"}
                  </button>
                  <span style={{ fontSize: 10, color: "#94A3B8", marginLeft: 8 }}>{solo ? "データに入っている色ごとの割合" : "CMYKは製版後の版量の方が正確です"}</span>
                </td></tr>
              )}
              {showCmyk && procRows.map(r => renderRow(r, true))}
            </tbody>
          </table>
          <div style={{ fontSize: 10, color: "#94A3B8", marginTop: 8, lineHeight: 1.7 }}>
            使用量 ＝ 1丁の面積 × 割合 × 面数 × 通し枚数 × 係数 ／ 作る量 ＝ 使用量 ＋ {loss.fixed}g ＋ 使用量の{loss.pct}%<br />
            「割合」は1丁（仕上がり＋ドブ）に対する値、「紙全体」は刷り本全体に換算した値（刷版の版量と比べるときはこちら）。ノセ（オーバープリント）は考慮せず、すべてヌキとして計算しています。
            <button onClick={() => setCoef({})} style={{ marginLeft: 8, fontSize: 10, padding: "1px 6px", border: "1px solid #E2E8F0", borderRadius: 4, background: "#fff", color: "#94A3B8", cursor: "pointer" }}>係数を初期値に戻す</button>
          </div>
        </>
      )}
      {sides.length > 0 && faces === 0 && <div style={{ fontSize: 12, color: "#94A3B8" }}>面数が0のため計算できません</div>}
    </Card>
  );
}
const rbStyleInk = active => ({ display: "inline-flex", alignItems: "center", cursor: "pointer", fontSize: 12, padding: "3px 10px", background: active ? "#EFF6FF" : "#F8FAFC", color: active ? "#1D4ED8" : "#64748B", border: `1.5px solid ${active ? "#93C5FD" : "#E2E8F0"}`, borderRadius: 6, userSelect: "none", fontWeight: active ? 600 : 400 });



// ── 面付け後の版画像（分版）と版量 ─────────────
// 1丁の色別の版（Workerで150dpiに分版済み）を、面付けの位置どおりに紙1枚分へ並べる。
// 版量 ＝ 版画像の濃さの平均（EQUIOSの版量と同じ考え方）。
const SHEET_SRC_DPI = 150;
function composeSheet({ page, cells, cellW, cellH, paperW, paperH, dpi, artDir }) {
  const k = dpi / 25.4;
  const W = Math.max(1, Math.round(paperW * k)), H = Math.max(1, Math.round(paperH * k));
  const sw = page.sepW, sh = page.sepH;
  const rot = artRotation(page.artW, page.artH, cellW, cellH, artDir);
  const out = {};
  Object.entries(page.seps).forEach(([name, src]) => {
    const dst = new Uint8Array(W * H);
    cells.forEach(c => {
      const x0 = Math.round(c.x * k), y0 = Math.round(c.y * k);
      const dw = Math.round((c.x + cellW) * k) - x0, dh = Math.round((c.y + cellH) * k) - y0;
      for (let v = 0; v < dh; v++) {
        const y = y0 + v; if (y < 0 || y >= H) continue;
        const fv = (v + 0.5) / dh;
        for (let u = 0; u < dw; u++) {
          const x = x0 + u; if (x < 0 || x >= W) continue;
          const fu = (u + 0.5) / dw;
          // 右回り：元画像の左上 → コマの右上 ／ 左回り：元画像の左上 → コマの左下
          const fx = rot === 90 ? fv : rot === -90 ? 1 - fv : fu;
          const fy = rot === 90 ? 1 - fu : rot === -90 ? fu : fv;
          const sx = Math.min(sw - 1, Math.floor(fx * sw)), sy = Math.min(sh - 1, Math.floor(fy * sh));
          dst[y * W + x] = src[sy * sw + sx];
        }
      }
    });
    out[name] = dst;
  });
  return { W, H, plates: out };
}
function plateCoverage(arr) { let s = 0; for (let i = 0; i < arr.length; i++) s += arr[i]; return s / (arr.length * 255); }
// 版を画像にする：色版は白地にインキの濃さを黒で（刷版のイメージ）／合成はCMYKを簡易的にRGBへ
function plateToCanvas(W, H, fill) {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d"); const img = ctx.createImageData(W, H); fill(img.data); ctx.putImageData(img, 0, 0); return cv;
}
function sepCanvas(W, H, arr) {
  return plateToCanvas(W, H, d => { for (let i = 0, j = 0; i < arr.length; i++, j += 4) { const g = 255 - arr[i]; d[j] = d[j + 1] = d[j + 2] = g; d[j + 3] = 255; } });
}
function compositeCanvas(W, H, plates) {
  const z = new Uint8Array(W * H), C = plates.C || z, M = plates.M || z, Y = plates.Y || z, K = plates.K || z;
  return plateToCanvas(W, H, d => {
    for (let i = 0, j = 0; i < C.length; i++, j += 4) {
      const kk = 1 - K[i] / 255;
      d[j] = (255 - C[i]) * kk; d[j + 1] = (255 - M[i]) * kk; d[j + 2] = (255 - Y[i]) * kk; d[j + 3] = 255;
    }
  });
}
function downloadCanvas(cv, name) {
  cv.toBlob(b => {
    const a = document.createElement("a"); a.download = name; a.href = URL.createObjectURL(b);
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }, "image/png");
}

function SheetPlates({ page, side, cells, cellW, cellH, paperW, paperH, artDir }) {
  const PREVIEW_DPI = 60;
  const [plate, setPlate] = useState(() => lsGet("meiwa-plate-size", { w: 0, h: 0 }));
  useEffect(() => lsSet("meiwa-plate-size", plate), [plate]);
  const [busy, setBusy] = useState(false);
  const sheet = useMemo(() => (page && cells.length ? composeSheet({ page, cells, cellW, cellH, paperW, paperH, dpi: PREVIEW_DPI, artDir }) : null),
    [page, cells, cellW, cellH, paperW, paperH, artDir]);
  const names = sheet ? Object.keys(sheet.plates) : [];
  const covs = useMemo(() => { const o = {}; names.forEach(n => { o[n] = plateCoverage(sheet.plates[n]); }); return o; }, [sheet]);
  const urls = useMemo(() => {
    if (!sheet) return null;
    const o = { _: compositeCanvas(sheet.W, sheet.H, sheet.plates).toDataURL() };
    names.forEach(n => { o[n] = sepCanvas(sheet.W, sheet.H, sheet.plates[n]).toDataURL(); });
    return o;
  }, [sheet]);
  if (!sheet) return null;
  const plateRatio = plate.w > 0 && plate.h > 0 ? (paperW * paperH) / (plate.w * plate.h) : 0;
  const label = n => ({ C: "C", M: "M", Y: "Y", K: "K" }[n] || n);
  const save = (which) => {
    setBusy(true);
    setTimeout(() => {
      const full = composeSheet({ page, cells, cellW, cellH, paperW, paperH, dpi: SHEET_SRC_DPI, artDir });
      const list = which === "_all" ? ["_", ...Object.keys(full.plates)] : [which];
      list.forEach((n, i) => setTimeout(() => {
        const cv = n === "_" ? compositeCanvas(full.W, full.H, full.plates) : sepCanvas(full.W, full.H, full.plates[n]);
        // ファイル名は環境によって日本語が落ちることがあるので英数字にする（特色名の記号は _ に）
        const safe = n === "_" ? "composite" : n.replace(/[^A-Za-z0-9-]+/g, "_");
        downloadCanvas(cv, `plate_${side === "裏" ? "back" : "front"}_${safe}.png`);
        if (i === list.length - 1) setBusy(false);
      }, i * 400));
    }, 30);
  };
  const thumb = { width: "100%", display: "block", border: "1px solid #CBD5E1", background: "#fff" };
  const btn = { fontSize: 10, padding: "2px 6px", border: "1px solid #CBD5E1", borderRadius: 4, background: "#fff", color: "#475569", cursor: "pointer" };
  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
        <SLabel c={`面付け後の版（${side}面）`} />
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#64748B" }}>
          版サイズ（任意）
          <input type="number" min={0} value={plate.w || ""} placeholder="幅" onChange={e => setPlate(p => ({ ...p, w: Math.max(0, Number(e.target.value)) }))} className="imp-input" style={{ width: 70, padding: "3px 6px", fontSize: 12 }} />×
          <input type="number" min={0} value={plate.h || ""} placeholder="高さ" onChange={e => setPlate(p => ({ ...p, h: Math.max(0, Number(e.target.value)) }))} className="imp-input" style={{ width: 70, padding: "3px 6px", fontSize: 12 }} />mm
          <button style={{ ...btn, fontSize: 11, padding: "4px 10px", fontWeight: 600 }} disabled={busy} onClick={() => save("_all")}>{busy ? "作成中…" : "⬇ 全部PNG（150dpi）"}</button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 10 }}>
        <div>
          <img src={urls._} style={thumb} alt="" />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>合成（CMYK）</span>
            <button style={btn} onClick={() => save("_")}>PNG</button>
          </div>
        </div>
        {names.map(n => (
          <div key={n}>
            <img src={urls[n]} style={thumb} alt="" />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4, gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 600 }}>{label(n)}　<span style={{ color: "#1D4ED8" }}>{(covs[n] * 100).toFixed(1)}%</span>
                {plateRatio > 0 && <span style={{ fontSize: 10, color: "#64748B", fontWeight: 400 }}>　版 {(covs[n] * plateRatio * 100).toFixed(1)}%</span>}
              </span>
              <button style={btn} onClick={() => save(n)}>PNG</button>
            </div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 10, color: "#94A3B8", marginTop: 8, lineHeight: 1.7 }}>
        版量 ＝ 紙1枚（{paperW}×{paperH}mm）の版画像の平均の濃さ。{plateRatio > 0 ? `「版」は版サイズ ${plate.w}×${plate.h}mm に対する値（EQUIOSの版量と比べるときはこちら）。` : "版サイズを入れると、版全体に対する値も出ます（EQUIOSの版量と比べるとき用）。"}
        カラーバー・トンボは含みません。ノセは考慮せずヌキとして計算。合成の色は簡易表示です（特色は各版で確認）。
      </div>
    </Card>
  );
}

// ── 用紙の候補：今の面付け（面数・並べ方・余白）がそのまま入る紙を探す ──
// sizes は「横×縦」（後ろの数字の向きに紙目）。断裁は CUTS を全部試す（App の断裁と同じ丸め方）
// need：製品の紙目の条件 "long"＝製品の長辺に紙目 / "short"＝短辺に紙目 / "any"＝指定なし
// 戻り値：{ list：候補（小さい順）, dropped：入るが、どの印刷機にも通せないので外した件数 }
function calcPaperCandidates({ sizes, unit, g, cols, rows, cellW, cellH, colGutters, rowGutters, kuwae, kuwaeJiri, marginLR, prodHoriz, prodVert, need, sheets }) {
  if (!sizes || cols <= 0 || rows <= 0) return { list: [], dropped: 0 };
  let dropped = 0;
  const k = unit === "cm" ? 10 : 1;
  const totalW = cols * cellW + colGutters.reduce((a, b) => a + b, 0);
  const totalH = rows * cellH + rowGutters.reduce((a, b) => a + b, 0);
  // 紙の上で製品の長辺が横向きか（正方形なら null＝紙目はどちらでも可）
  const longHoriz = prodHoriz > prodVert ? true : prodHoriz < prodVert ? false : null;
  const out = [];
  sizes.forEach(([a, b]) => {
    const W = a * k, H = b * k;
    const full = Math.max(W, H), short = Math.min(W, H);
    const grainAlongLong = H >= W;   // 縦（後ろの数字）が長辺ならタテ目
    CUTS.forEach((cut, cutIdx) => {
      const rw = Math.round(full / cut.cols), rh = Math.round(short / cut.rows);
      const pw = Math.max(rw, rh), ph = Math.min(rw, rh);
      const rotated = rw < rh;                       // 断裁で90度回った
      const grainHoriz = grainAlongLong !== rotated; // 横長表示で紙目が横向き（＝表示上のタテ目）
      if (totalW > pw - 2 * marginLR + 1e-6 || totalH > ph - kuwae - kuwaeJiri + 1e-6) return;
      const prodGrain = longHoriz === null ? "any" : (grainHoriz === longHoriz ? "long" : "short");
      if (need !== "any" && prodGrain !== "any" && prodGrain !== need) return;
      const presses = pressesFor(pw, ph, g);
      if (presses.length === 0) { dropped++; return; }
      const pieces = cut.cols * cut.rows;
      out.push({ a, b, W, H, grainAlongLong, cutIdx, cut, pw, ph, grainHoriz, prodGrain, presses, area: pw * ph, pieces, fullSheets: Math.ceil(sheets / pieces) });
    });
  });
  out.sort((x, y) => x.area - y.area || x.pieces - y.pieces);
  return { list: out, dropped };
}

const GRAIN_NAME = { long: "長辺に沿う", short: "短辺に沿う", any: "どちらでも" };

function PaperCandidates({ layout, current, onApply }) {
  const [kindIdx, setKindIdx] = useState(0);
  const [g, setG] = useState("");          // 坪量（未選択は ""）
  const [need, setNeed] = useState("any"); // 製品の紙目
  const stock = PAPER_STOCKS[kindIdx];
  const w = stock.weights.find(x => String(x.g) === g);
  const { list, dropped } = useMemo(() => w ? calcPaperCandidates({ ...layout, sizes: w.sizes, unit: stock.unit, g: w.g, need }) : { list: [], dropped: 0 },
    [w, stock, need, layout]);
  const maxArea = list.length ? list[list.length - 1].area : 0;
  const longHoriz = layout.prodHoriz > layout.prodVert ? true : layout.prodHoriz < layout.prodVert ? false : null;
  const curGrain = longHoriz === null ? "any" : (current.grainHoriz === longHoriz ? "long" : "short");
  const th = { textAlign: "right", color: "#94A3B8", fontWeight: 400, padding: "0 4px 6px", borderBottom: "1px solid #F1F5F9", whiteSpace: "nowrap", position: "sticky", top: 0, background: "#fff" };
  const td = { textAlign: "right", padding: "6px 4px", borderBottom: "1px solid #F8FAFC", whiteSpace: "nowrap" };
  const tag = (txt, bg, fg) => <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 4, background: bg, color: fg, marginLeft: 4, fontWeight: 600 }}>{txt}</span>;
  const rb = active => ({ display: "inline-flex", alignItems: "center", cursor: "pointer", fontSize: 12, padding: "3px 10px", background: active ? "#EFF6FF" : "#F8FAFC", color: active ? "#1D4ED8" : "#64748B", border: `1.5px solid ${active ? "#93C5FD" : "#E2E8F0"}`, borderRadius: 6, userSelect: "none", fontWeight: active ? 600 : 400 });

  return (
    <Card>
      <SLabel c="この面付けが入る用紙"/>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
        <div><FLabel c="紙の種類"/>
          <select className="imp-select" value={kindIdx} onChange={e => { setKindIdx(Number(e.target.value)); setG(""); }}>
            {PAPER_STOCKS.map((s, i) => <option key={i} value={i}>{s.kind}</option>)}
          </select></div>
        <div><FLabel c="坪量"/>
          <select className="imp-select" value={g} onChange={e => setG(e.target.value)}>
            <option value="">選んでください</option>
            {stock.weights.map(x => <option key={x.g} value={String(x.g)}>{x.g}g/㎡（{x.sizes.length}寸法）</option>)}
          </select></div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <span style={{ fontSize: 11, color: "#64748B", fontWeight: 500 }}>製品の紙目</span>
        <label style={rb(need === "long")} onClick={() => setNeed("long")}>タテ目（長辺に沿う）</label>
        <label style={rb(need === "short")} onClick={() => setNeed("short")}>ヨコ目（短辺に沿う）</label>
        <label style={rb(need === "any")} onClick={() => setNeed("any")}>指定なし</label>
      </div>
      <div style={{ fontSize: 11, color: "#64748B", marginBottom: 8, lineHeight: 1.6 }}>
        今の面付け（横{layout.cols}×縦{layout.rows}＝{layout.cols * layout.rows}面、絵柄の向き・余白・ドブ（余白）はそのまま）が入る紙を、断裁も含めて小さい順に並べます。行を押すと、その紙に切り替わります。
        {longHoriz === null && <div style={{ color: "#94A3B8" }}>製品が正方形なので、紙目はどちらでも入る扱いです。</div>}
      </div>
      {need === "any" && longHoriz !== null && (
        <div style={{ fontSize: 11, color: "#92400E", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 6, padding: "5px 8px", marginBottom: 8 }}>
          製品の紙目が「指定なし」です。紙目が決まっている仕事は、上で選んでください。
        </div>
      )}
      {need !== "any" && curGrain !== "any" && curGrain !== need && (
        <div style={{ fontSize: 11, color: "#991B1B", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "5px 8px", marginBottom: 8 }}>
          今の紙（{current.paperW}×{current.paperH}mm）では、紙目が製品の{GRAIN_NAME[curGrain]}向きになります（指定は{GRAIN_NAME[need]}）。
        </div>
      )}
      {!w ? (
        <div style={{ fontSize: 12, color: "#94A3B8", padding: "10px 0" }}>坪量を選ぶと候補が出ます</div>
      ) : list.length === 0 ? (
        <div style={{ fontSize: 12, color: "#B91C1C", padding: "10px 0" }}>
          {dropped > 0 ? `この坪量には、今の面付けが入り、印刷機に通せる紙がありません（入るが印刷機に合わない紙 ${dropped} 件）` : "この坪量には、今の面付けが入る紙がありません"}
        </div>
      ) : (
        <>
          <div style={{ maxHeight: 340, overflowY: "auto" }}>
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
              <thead><tr>
                <th style={{ ...th, textAlign: "left" }}>紙（全判・{stock.unit}）</th>
                <th style={{ ...th, textAlign: "left" }}>断裁</th>
                <th style={th}>断裁後（mm）</th>
                <th style={th}>製品の紙目</th>
                <th style={th}>全判の枚数</th>
                <th style={th}>面積（最大比）</th>
                <th style={{ ...th, textAlign: "left" }}>通せる印刷機</th>
              </tr></thead>
              <tbody>
                {list.map((r, i) => {
                  const isCur = r.pw === current.paperW && r.ph === current.paperH && r.grainHoriz === current.grainHoriz;
                  return (
                    <tr key={`${r.a}x${r.b}-${r.cutIdx}`} onClick={() => onApply(r)} title="この紙に切り替える"
                      style={{ cursor: "pointer", background: isCur ? "#EFF6FF" : undefined }}>
                      <td style={{ ...td, textAlign: "left" }}>{r.a}×{r.b}<span style={{ color: "#94A3B8", marginLeft: 4 }}>{r.grainAlongLong ? "タテ目" : "ヨコ目"}</span></td>
                      <td style={{ ...td, textAlign: "left" }}>{r.cut.label}</td>
                      <td style={td}>{r.pw}×{r.ph}</td>
                      <td style={{ ...td, color: "#64748B" }}>{GRAIN_NAME[r.prodGrain]}</td>
                      <td style={td}>{r.fullSheets.toLocaleString()}枚</td>
                      <td style={{ ...td, fontWeight: 600 }}>
                        {Math.round(r.area / maxArea * 100)}%
                        {i === 0 && tag("いちばん小さい", "#DCFCE7", "#166534")}
                        {i === list.length - 1 && list.length > 1 && tag("いちばん大きい", "#F1F5F9", "#475569")}
                        {isCur && tag("今の紙", "#DBEAFE", "#1D4ED8")}
                      </td>
                      <td style={{ ...td, textAlign: "left", fontSize: 11, color: "#64748B", whiteSpace: "normal" }}>
                        {r.presses.map((p, j) => <span key={p.name}>{j > 0 && "・"}{p.name}{p.ask && <span style={{ color: "#B45309" }}>（要相談）</span>}</span>)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 10, color: "#94A3B8", marginTop: 6, lineHeight: 1.6 }}>
            候補 {list.length} 件{dropped > 0 && `（入るが、どの印刷機にも通せない紙 ${dropped} 件は外しました）`}。断裁後の紙1枚に {layout.cols * layout.rows} 面、必要用紙 {layout.sheets.toLocaleString()} 枚（予備なし）から全判の枚数を出しています。
            印刷機は、断裁後の紙の大きさ（長辺＝用紙幅）と坪量（厚紙の上限）だけで判定しています。要相談＝厚紙の上限を超え、限界以内。紙の在庫・銘柄は紙の表で確かめてください。
          </div>
        </>
      )}
    </Card>
  );
}

// ── メインアプリ ──────────────────────────
export default function App() {
  // 紙サイズ
  const [paperPreset, setPaperPreset] = useState(0);
  const [customW, setCustomW]         = useState(500);
  const [customH, setCustomH]         = useState(700);
  const [grain, setGrain]             = useState("tate");
  // 断裁
  const [cutIdx, setCutIdx]           = useState(0);
  // 余白
  const [kuwae, setKuwae]             = useState(0);
  const [kuwaeJiri, setKuwaeJiri]     = useState(0);
  const [marginLR, setMarginLR]       = useState(0);
  const [gutterH, setGutterH]         = useState(0);
  const [gutterV, setGutterV]         = useState(0);

  // 付け合わせモード
  const [impositionMode, setImpositionMode] = useState("single"); // "single" | "multi"

  // ── 単品モード用 ──
  const [designW, setDesignW]         = useState(210);
  const [designH, setDesignH]         = useState(297);
  const [bleed, setBleed]             = useState(0);
  const [rotate90, setRotate90]       = useState(false);
  const [manualCols, setManualCols]   = useState(4);
  const [manualRows, setManualRows]   = useState(2);
  const [manualRotated, setManualRotated] = useState(false);
  const [copies, setCopies]           = useState(1000);
  const [gutterMode, setGutterMode]   = useState("uniform");
  const [customColGutters, setCustomColGutters] = useState([]);
  const [customRowGutters, setCustomRowGutters] = useState([]);
  const [centerLayout, setCenterLayout] = useState(false);
  const [offsetMode, setOffsetMode]   = useState("auto");
  const [offsetXmm, setOffsetXmm]     = useState(0);
  const [offsetYmm, setOffsetYmm]     = useState(0);
  // 入稿PDF（絵柄）：面付けプレビューとインキ試算で共有
  const ink = useInkPdf({ bleed, designW, designH });
  const [artSide, setArtSide] = useState("表");   // プレビューに出す面
  const [artDir, setArtDir]   = useState("cw");   // 横置き時の絵柄の回し方 cw:右回り ccw:左回り
  const [showArt, setShowArt] = useState(true);
  const art = ink.arts[artSide] || ink.arts["表"] || null;
  const svgRef = useRef(null);

  // ── 複数絵柄モード用 ──
  const [multiItems, setMultiItems] = useState([
    { id: 1, name: "絵柄A", w: 91,  h: 55,  bleed: 0, copies: 1000, rotate90: false, cols: 4, rows: 2, placement: "new_row", gapBefore: 0, hAlign: "left" },
    { id: 2, name: "絵柄B", w: 148, h: 100, bleed: 0, copies: 500,  rotate90: false, cols: 3, rows: 1, placement: "new_row", gapBefore: 0, hAlign: "left" },
  ]);
  const [zoneGap, setZoneGap] = useState(0);

  const addMultiItem = () => {
    const idx = multiItems.length;
    const name = `絵柄${"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[idx] || idx+1}`;
    setMultiItems(prev => [...prev, { id: Date.now(), name, w: 100, h: 100, bleed: 0, copies: 1000, rotate90: false, cols: 1, rows: 1, placement: "new_row", gapBefore: 0, hAlign: "left" }]);
  };
  const removeMultiItem = (id) => setMultiItems(prev => prev.filter(i => i.id !== id));
  const updateMultiItem = (id, key, val) => setMultiItems(prev => prev.map(i => i.id===id ? {...i,[key]:val} : i));

  // 紙サイズ
  const preset  = PAPER_SIZES[paperPreset];
  const baseW   = preset.w ?? customW;
  const baseH   = preset.h ?? customH;
  const grainW  = grain==="tate" ? baseW : baseH;
  const grainH  = grain==="tate" ? baseH : baseW;
  const fullW   = Math.max(grainW, grainH);
  const fullH   = Math.min(grainW, grainH);
  const cut     = CUTS[cutIdx];
  const cutRawW = Math.round(fullW/cut.cols);
  const cutRawH = Math.round(fullH/cut.rows);
  const paperW  = Math.max(cutRawW, cutRawH);
  const paperH  = Math.min(cutRawW, cutRawH);
  const cutRotated = cutRawW < cutRawH;
  const effectiveGrain = cutRotated ? (grain==="tate"?"yoko":"tate") : grain;

  // 単品計算
  const dW = rotate90 ? designH : designW;
  const dH = rotate90 ? designW : designH;
  const result = useMemo(() =>
    impositionMode==="single" ? calcImposition({paperW,paperH,designW:dW,designH:dH,bleed,kuwae,kuwaeJiri,marginLR,gutterH,gutterV}) : null,
    [impositionMode,paperW,paperH,dW,dH,bleed,kuwae,kuwaeJiri,marginLR,gutterH,gutterV]
  );
  const bestMode = result && result.normal.count>=result.rotated.count ? "normal" : "rotated";
  const manualBase = result ? (manualRotated ? result.rotated : result.normal) : null;
  const clampedCols = manualBase ? Math.min(manualCols, manualBase.cols) : manualCols;
  const clampedRows = manualBase ? Math.min(manualRows, manualBase.rows) : manualRows;
  const manualCount = clampedCols * clampedRows;
  const manualYield = manualBase && manualCount>0 ? (manualCount*manualBase.effW*manualBase.effH)/(paperW*paperH)*100 : 0;

  const nColGaps = Math.max(0, clampedCols-1);
  const nRowGaps = Math.max(0, clampedRows-1);
  const activeColGutters = useMemo(() => gutterMode==="custom"&&customColGutters.length===nColGaps ? customColGutters : Array(nColGaps).fill(gutterH), [gutterMode,customColGutters,nColGaps,gutterH]);
  const activeRowGutters = useMemo(() => gutterMode==="custom"&&customRowGutters.length===nRowGaps ? customRowGutters : Array(nRowGaps).fill(gutterV), [gutterMode,customRowGutters,nRowGaps,gutterV]);

  const switchToCustomGutter = () => { setCustomColGutters(Array(nColGaps).fill(gutterH)); setCustomRowGutters(Array(nRowGaps).fill(gutterV)); setGutterMode("custom"); };
  const updateColGutter = (i,val) => { const a=[...activeColGutters]; a[i]=Math.max(0,val); setCustomColGutters(a); };
  const updateRowGutter = (i,val) => { const a=[...activeRowGutters]; a[i]=Math.max(0,val); setCustomRowGutters(a); };

  const spareCalc = useMemo(() => {
    if (!manualBase||clampedCols===0||clampedRows===0||!result) return null;
    const sumColG = activeColGutters.reduce((a,b)=>a+b,0);
    const sumRowG = activeRowGutters.reduce((a,b)=>a+b,0);
    const totalW = clampedCols*manualBase.effW+sumColG;
    const totalH = clampedRows*manualBase.effH+sumRowG;
    const spareW = Math.max(0, result.usableW-totalW);
    const spareH = Math.max(0, result.usableH-totalH);
    let offX, offY;
    if (offsetMode==="manual") { offX=Math.min(Math.max(0,offsetXmm),spareW); offY=Math.min(Math.max(0,offsetYmm),spareH); }
    else { offX=spareW/2; offY=centerLayout?spareH/2:spareH; }
    return { offX,offY,spareW,spareH, leftMm:Math.round(offX*10)/10, rightMm:Math.round((spareW-offX)*10)/10, topMm:Math.round(offY*10)/10, bottomMm:Math.round((spareH-offY)*10)/10 };
  }, [manualBase,clampedCols,clampedRows,result,activeColGutters,activeRowGutters,offsetMode,offsetXmm,offsetYmm,centerLayout]);

  // 面付け後の版画像用：紙の左上からのコマ位置（mm、ドブ込みのコマ）
  const sheetCells = useMemo(() => {
    if (!manualBase || !spareCalc || clampedCols === 0 || clampedRows === 0) return [];
    const out = []; let y = kuwaeJiri + spareCalc.offY;
    for (let r = 0; r < clampedRows; r++) {
      let x = marginLR + spareCalc.offX;
      for (let c = 0; c < clampedCols; c++) { out.push({ x, y }); x += manualBase.effW + (activeColGutters[c] || 0); }
      y += manualBase.effH + (activeRowGutters[r] || 0);
    }
    return out;
  }, [manualBase, spareCalc, clampedCols, clampedRows, kuwaeJiri, marginLR, activeColGutters, activeRowGutters]);

  // 用紙の候補：今の面付けをそのまま使う（製品の向きは絵柄の置き方で決まる）
  const candLayout = useMemo(() => manualBase && manualCount > 0 ? {
    cols: clampedCols, rows: clampedRows, cellW: manualBase.effW, cellH: manualBase.effH,
    colGutters: activeColGutters, rowGutters: activeRowGutters, kuwae, kuwaeJiri, marginLR,
    prodHoriz: manualRotated ? dH : dW, prodVert: manualRotated ? dW : dH,
    sheets: Math.ceil(copies / manualCount),
  } : null, [manualBase, manualCount, clampedCols, clampedRows, activeColGutters, activeRowGutters, kuwae, kuwaeJiri, marginLR, manualRotated, dW, dH, copies]);
  // 候補の行を押したとき：カスタム紙（短辺×長辺）＋紙目＋断裁に切り替える
  const applyCandidate = (r) => {
    setPaperPreset(PAPER_SIZES.findIndex(s => s.w === null));
    setCustomW(Math.min(r.W, r.H)); setCustomH(Math.max(r.W, r.H));
    setGrain(r.grainAlongLong ? "tate" : "yoko");
    setCutIdx(r.cutIdx);
  };

  // 複数絵柄計算
  const multiLayout = useMemo(() =>
    impositionMode==="multi" ? calcMultiLayout(multiItems,paperW,paperH,kuwae,kuwaeJiri,marginLR,gutterH,gutterV,zoneGap) : null,
    [impositionMode,multiItems,paperW,paperH,kuwae,kuwaeJiri,marginLR,gutterH,gutterV,zoneGap]
  );

  // エクスポート（単品）
  const exportImage = (format) => {
    const useArt = showArt && art;
    if (useArt) { const im = new Image(); im.onload = () => exportImageDraw(format, im); im.onerror = () => exportImageDraw(format, null); im.src = art.url; }
    else exportImageDraw(format, null);
  };
  const exportImageDraw = (format, artImg) => {
    const SW=300,PW=600,PH=260,W=SW+PW+20,H=PH+140;
    const canvas=document.createElement("canvas");
    canvas.width=W*2; canvas.height=H*2;
    const ctx=canvas.getContext("2d");
    ctx.scale(2,2);
    ctx.fillStyle="#fff"; ctx.fillRect(0,0,W,H);
    ctx.fillStyle="#0F172A"; ctx.font="bold 15px sans-serif"; ctx.fillText("面付け計算結果",16,28);
    ctx.fillStyle="#94A3B8"; ctx.font="10px sans-serif"; ctx.fillText(new Date().toLocaleString("ja-JP"),16,44);
    ctx.strokeStyle="#E2E8F0"; ctx.beginPath(); ctx.moveTo(12,52); ctx.lineTo(W-12,52); ctx.stroke();
    const rows2=[["用紙",`${preset.label}（${grain==="tate"?"タテ目":"ヨコ目"}）`],["断裁",`${cut.label} / 断裁後 ${paperW}×${paperH}mm`],["製品サイズ",`${dW}×${dH}mm${bleed>0?` / ドブ ${bleed}mm`:""}`],["クワエ",`下${kuwae}mm / 上${kuwaeJiri}mm`],["左右余白",`${marginLR}mm`],["ドブ（余白）",`横${gutterH}mm / 縦${gutterV}mm`],["面付け",`横${clampedCols}×縦${clampedRows} = ${manualCount}面`],["必要用紙",`${manualCount>0?Math.ceil(copies/manualCount).toLocaleString():"―"}枚 / ${copies.toLocaleString()}部`],["歩留まり",`${manualYield.toFixed(1)}%`]];
    ctx.font="bold 10px sans-serif"; ctx.fillStyle="#475569"; ctx.fillText("■ 設定値",16,68);
    rows2.forEach(([label,val],i) => { const y=80+i*22; ctx.fillStyle=i%2===0?"#F8FAFC":"#fff"; ctx.fillRect(12,y-8,SW-10,20); ctx.fillStyle="#94A3B8"; ctx.font="9px sans-serif"; ctx.fillText(label,16,y+5); ctx.fillStyle="#1E293B"; ctx.font="10px sans-serif"; ctx.fillText(val,82,y+5); });
    ctx.strokeStyle="#E2E8F0"; ctx.beginPath(); ctx.moveTo(SW+4,56); ctx.lineTo(SW+4,H-12); ctx.stroke();
    const pad=10,ox0=SW+14+pad,oy0=62+pad,scale=Math.min((PW-pad*2)/paperW,(PH-pad*2)/paperH);
    const pw=paperW*scale,ph=paperH*scale,ox=ox0+(PW-pad*2-pw)/2,oy=oy0+(PH-pad*2-ph)/2;
    ctx.fillStyle="#fff"; ctx.fillRect(ox,oy,pw,ph); ctx.strokeStyle="#E24B4A"; ctx.lineWidth=1.5; ctx.strokeRect(ox,oy,pw,ph);
    const mK=kuwae*scale,mKJ=kuwaeJiri*scale,mLR2=marginLR*scale;
    const uw=(paperW-2*marginLR)*scale,uh=(paperH-kuwae-kuwaeJiri)*scale;
    if(mKJ>0){ctx.fillStyle="rgba(148,163,184,0.15)";ctx.fillRect(ox,oy,pw,mKJ);}
    if(mK>0){ctx.fillStyle="rgba(226,75,74,0.12)";ctx.fillRect(ox,oy+ph-mK,pw,mK);}
    if(mLR2>0){ctx.fillStyle="rgba(226,75,74,0.08)";ctx.fillRect(ox,oy,mLR2,ph);ctx.fillRect(ox+pw-mLR2,oy,mLR2,ph);}
    if(manualBase&&clampedCols>0&&clampedRows>0){
      const iw=manualBase.effW*scale,ih=manualBase.effH*scale,gH=gutterH*scale,gV=gutterV*scale;
      const totalW2=clampedCols*iw+(clampedCols-1)*gH,totalH2=clampedRows*ih+(clampedRows-1)*gV;
      const spW=uw-totalW2,spH=uh-totalH2;
      const offX=spareCalc?spareCalc.offX*scale:spW/2,offY=spareCalc?spareCalc.offY*scale:spH;
      const startX=ox+mLR2+offX,startY=oy+mKJ+offY,bp=bleed*scale;
      ctx.fillStyle="rgba(245,158,11,0.15)";
      if(offY>0.5)ctx.fillRect(ox+mLR2,oy+mKJ,uw,offY);
      if(spH-offY>0.5)ctx.fillRect(ox+mLR2,startY+totalH2,uw,spH-offY);
      if(offX>0.5)ctx.fillRect(ox+mLR2,startY,offX,totalH2);
      if(spW-offX>0.5)ctx.fillRect(startX+totalW2,startY,spW-offX,totalH2);
      for(let r=0;r<clampedRows;r++)for(let c=0;c<clampedCols;c++){
        const cx=startX+c*(iw+gH),cy=startY+r*(ih+gV);
        if(artImg){
          const rot=artRotation(art.w,art.h,iw,ih,artDir);
          ctx.save();ctx.translate(cx+iw/2,cy+ih/2);ctx.rotate(rot*Math.PI/180);
          const w=rot?ih:iw,h=rot?iw:ih;ctx.drawImage(artImg,-w/2,-h/2,w,h);ctx.restore();
          ctx.strokeStyle="#2563EB";ctx.lineWidth=0.6;ctx.strokeRect(cx+bp,cy+bp,iw-bp*2,ih-bp*2);
        } else {
          ctx.fillStyle="#E8ECF0";ctx.fillRect(cx+bp,cy+bp,iw-bp*2,ih-bp*2);
          ctx.strokeStyle="#64748B";ctx.lineWidth=0.8;ctx.strokeRect(cx+bp,cy+bp,iw-bp*2,ih-bp*2);
        }
      }
    }
    ctx.fillStyle="#475569";ctx.font="bold 10px sans-serif";ctx.fillText("■ レイアウトプレビュー",SW+14,58);
    const dateStr=new Date().toLocaleDateString("ja-JP").replace(/\//g,"-");
    if(format==="pdf"){
      const s=document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
      s.onload=()=>{const{jsPDF}=window.jspdf;const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4"});pdf.addImage(canvas.toDataURL("image/png"),"PNG",5,5,287,287*(H*2)/(W*2));pdf.save(`面付け計算_${dateStr}.pdf`);};
      document.head.appendChild(s);
    } else {
      const a=document.createElement("a");a.download=`面付け計算_${dateStr}.${format}`;a.href=canvas.toDataURL(format==="jpeg"?"image/jpeg":"image/png",0.95);a.click();
    }
  };

  const inp = (val,set,min=0) => <input type="number" min={min} step={1} value={val} onChange={e=>set(Math.max(min,Number(e.target.value)))} className="imp-input"/>;
  const rbStyle = active => ({display:"inline-flex",alignItems:"center",gap:4,cursor:"pointer",fontSize:12,padding:"3px 10px",background:active?"#EFF6FF":"#F8FAFC",color:active?"#1D4ED8":"#64748B",border:`1.5px solid ${active?"#93C5FD":"#E2E8F0"}`,borderRadius:6,userSelect:"none",fontWeight:active?600:400});

  return (
    <div style={{fontFamily:"'Noto Sans JP','Hiragino Sans',sans-serif",padding:"1.25rem",color:"#1E293B",background:"#F8FAFC",minHeight:"100vh"}}>
      <style>{`
        .imp-input,.imp-select{width:100%;box-sizing:border-box;padding:7px 10px;font-size:14px;border:2px solid #CBD5E1;border-radius:6px;background:#F8FAFC;color:#1E293B;outline:none;transition:border-color .15s,box-shadow .15s;appearance:auto;}
        .imp-input:hover,.imp-select:hover{border-color:#94A3B8;background:#F1F5F9;}
        .imp-input:focus,.imp-select:focus{border-color:#3B82F6;background:#fff;box-shadow:0 0 0 3px rgba(59,130,246,.18);}
        .imp-select{cursor:pointer;}
        .multi-item-row{background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:10px 12px;margin-bottom:8px;}
        .zone-badge{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:middle;}
      `}</style>

      <h2 style={{fontSize:20,fontWeight:700,margin:"0 0 1.25rem",color:"#0F172A"}}>面付け計算ツール</h2>

      <div style={{display:"grid",gridTemplateColumns:"360px 1fr",gap:16,alignItems:"start",height:"calc(100vh - 80px)"}}>

        {/* ── 左：入力パネル（独立スクロール） ── */}
        <div style={{display:"flex",flexDirection:"column",gap:12,height:"100%",overflowY:"auto",paddingRight:4,paddingBottom:16}}>

          {/* 付け合わせモード */}
          <Card>
            <SLabel c="付け合わせモード"/>
            <div style={{display:"flex",gap:6}}>
              <label style={rbStyle(impositionMode==="single")} onClick={()=>setImpositionMode("single")}>単品</label>
              <label style={rbStyle(impositionMode==="multi")} onClick={()=>setImpositionMode("multi")}>複数絵柄の混在</label>
            </div>
          </Card>

          {/* 単品モード：製品サイズ */}
          {impositionMode==="single" && (
            <Card>
              <SLabel c="製品サイズ（仕上がり）"/>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
                <div><FLabel c="幅 (mm)"/>{inp(designW,setDesignW,1)}</div>
                <div><FLabel c="高さ (mm)"/>{inp(designH,setDesignH,1)}</div>
              </div>
              <label style={{display:"flex",alignItems:"center",gap:6,cursor:"pointer",fontSize:12,color:"#475569"}}>
                <input type="checkbox" checked={rotate90} onChange={e=>setRotate90(e.target.checked)} style={{width:14,height:14}}/>
                90度回転（{rotate90?`${dW}×${dH}mm`:`${designW}×${designH}mm`}→{rotate90?`${designW}×${designH}mm`:`${dH}×${dW}mm`}）
              </label>
            </Card>
          )}

          {/* 単品モード：入稿PDF（絵柄） */}
          {impositionMode==="single" && <InkSourceCard ink={ink} bleed={bleed}/>}

          {/* 紙サイズ */}
          <Card>
            <SLabel c="紙サイズ"/>
            <select className="imp-select" value={paperPreset} onChange={e=>setPaperPreset(Number(e.target.value))} style={{marginBottom:8}}>
              {PAPER_SIZES.map((s,i)=><option key={i} value={i}>{s.label}{s.w?` ${s.w}×${s.h}mm`:""}</option>)}
            </select>
            {preset.w===null && (
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
                <div><FLabel c="幅 (mm)"/>{inp(customW,setCustomW,1)}</div>
                <div><FLabel c="高さ (mm)"/>{inp(customH,setCustomH,1)}</div>
              </div>
            )}
            <div style={{display:"flex",alignItems:"center",gap:6,marginTop:4}}>
              <span style={{fontSize:11,color:"#94A3B8"}}>紙目</span>
              <label style={rbStyle(grain==="tate")} onClick={()=>setGrain("tate")}>タテ目</label>
              <label style={rbStyle(grain==="yoko")} onClick={()=>setGrain("yoko")}>ヨコ目</label>
              <span style={{fontSize:11,color:"#94A3B8",marginLeft:4}}>{fullW}×{fullH}mm</span>
            </div>
          </Card>

          {/* 断裁 */}
          <Card>
            <SLabel c="断裁"/>
            <select className="imp-select" value={cutIdx} onChange={e=>setCutIdx(Number(e.target.value))} style={{marginBottom:6}}>
              {CUTS.map((c,i)=><option key={i} value={i}>{c.label}（{c.cols}×{c.rows}）</option>)}
            </select>
            <div style={{fontSize:11,color:"#64748B",marginTop:4}}>断裁後：<b>{paperW} × {paperH} mm</b><span style={{color:"#94A3B8",marginLeft:6}}>（{cut.cols*cut.rows}枚取り）</span></div>
          </Card>

          {/* 単品：付け合わせ */}
          {impositionMode==="single" && (
            <Card>
              <SLabel c="付け合わせ"/>
              <div style={{marginBottom:14}}>
                <div style={{display:"flex",gap:6,marginBottom:10}}>
                  <label style={rbStyle(!manualRotated)} onClick={()=>setManualRotated(false)}>絵柄 縦置き</label>
                  <label style={rbStyle(manualRotated)} onClick={()=>setManualRotated(true)}>絵柄 横置き（90°）</label>
                </div>
                <FLabel c="横（列数）× 縦（行数）"/>
                <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:8,alignItems:"center",marginBottom:8}}>
                  {inp(manualCols,setManualCols,1)}
                  <span style={{fontSize:18,color:"#CBD5E1",textAlign:"center"}}>×</span>
                  {inp(manualRows,setManualRows,1)}
                </div>
                {manualBase&&(manualCols>manualBase.cols||manualRows>manualBase.rows)&&(
                  <div style={{fontSize:11,color:"#E24B4A",padding:"6px 10px",background:"#FFF0F0",borderRadius:5,marginBottom:6,lineHeight:1.6}}>
                    ⚠️ 紙に収まりません（最大: 横{manualBase.cols} × 縦{manualBase.rows}）
                  </div>
                )}
                <div style={{marginTop:10}}>
                  <FLabel c="ドブ（塗り足し）/ 面 (mm)"/>
                  {inp(bleed,setBleed,0)}
                  {bleed>0&&<div style={{fontSize:11,color:"#94A3B8",marginTop:5}}>断裁込み: {dW+bleed*2} × {dH+bleed*2} mm</div>}
                </div>
              </div>
              <div style={{borderTop:"1px solid #F1F5F9",paddingTop:12}}>
                <FLabel c="印刷部数（仕上がり枚数）"/>
                {inp(copies,setCopies,1)}
              </div>
            </Card>
          )}

          {/* 複数絵柄：絵柄リスト */}
          {impositionMode==="multi" && (
            <Card>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
                <SLabel c="絵柄リスト"/>
                <button onClick={addMultiItem} style={{fontSize:12,padding:"4px 12px",border:"1.5px solid #3B82F6",borderRadius:5,background:"#EFF6FF",color:"#2563EB",cursor:"pointer",fontWeight:600}}>
                  ＋ 絵柄を追加
                </button>
              </div>
              {multiItems.map((item,idx) => {
                const color = ZONE_COLORS[idx%ZONE_COLORS.length];
                return (
                  <div key={item.id} className="multi-item-row">
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
                      <div style={{display:"flex",alignItems:"center",gap:8}}>
                        <span className="zone-badge" style={{background:color.stroke}}/>
                        <input value={item.name} onChange={e=>updateMultiItem(item.id,"name",e.target.value)}
                          style={{border:"1px solid #E2E8F0",borderRadius:4,padding:"2px 6px",fontSize:12,width:64,color:"#1E293B"}}/>
                      </div>
                      {multiItems.length>1&&(
                        <button onClick={()=>removeMultiItem(item.id)} style={{fontSize:11,padding:"2px 8px",border:"1px solid #FCA5A5",borderRadius:4,background:"#FEF2F2",color:"#DC2626",cursor:"pointer"}}>削除</button>
                      )}
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
                      <div>
                        <FLabel c="幅 (mm)"/>
                        <input type="number" min={1} value={item.w} onChange={e=>updateMultiItem(item.id,"w",Math.max(1,Number(e.target.value)))} className="imp-input"/>
                      </div>
                      <div>
                        <FLabel c="高さ (mm)"/>
                        <input type="number" min={1} value={item.h} onChange={e=>updateMultiItem(item.id,"h",Math.max(1,Number(e.target.value)))} className="imp-input"/>
                      </div>
                      <div>
                        <FLabel c="ドブ (mm)"/>
                        <input type="number" min={0} value={item.bleed} onChange={e=>updateMultiItem(item.id,"bleed",Math.max(0,Number(e.target.value)))} className="imp-input"/>
                      </div>
                      <div>
                        <FLabel c="部数"/>
                        <input type="number" min={1} value={item.copies} onChange={e=>updateMultiItem(item.id,"copies",Math.max(1,Number(e.target.value)))} className="imp-input"/>
                      </div>
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:6,alignItems:"center",marginBottom:6}}>
                      <div>
                        <FLabel c="横（列数）"/>
                        <input type="number" min={1} value={item.cols} onChange={e=>updateMultiItem(item.id,"cols",Math.max(1,Number(e.target.value)))} className="imp-input"/>
                      </div>
                      <span style={{fontSize:16,color:"#CBD5E1",textAlign:"center",marginTop:14}}>×</span>
                      <div>
                        <FLabel c="縦（行数）"/>
                        <input type="number" min={1} value={item.rows} onChange={e=>updateMultiItem(item.id,"rows",Math.max(1,Number(e.target.value)))} className="imp-input"/>
                      </div>
                    </div>
                    <label style={{display:"flex",alignItems:"center",gap:6,fontSize:11,color:"#64748B",cursor:"pointer"}}>
                      <input type="checkbox" checked={item.rotate90} onChange={e=>updateMultiItem(item.id,"rotate90",e.target.checked)} style={{width:12,height:12}}/>
                      90度回転
                    </label>
                    {idx > 0 && (
                      <div style={{marginTop:8,paddingTop:8,borderTop:"1px dashed #E2E8F0"}}>
                        <FLabel c="配置"/>
                        <div style={{display:"flex",gap:6,marginBottom:8}}>
                          <label style={rbStyle(item.placement==="new_row")} onClick={()=>updateMultiItem(item.id,"placement","new_row")}>↓ 下に並べる</label>
                          <label style={rbStyle(item.placement==="beside")} onClick={()=>updateMultiItem(item.id,"placement","beside")}>→ 横に並べる</label>
                          <label style={rbStyle(item.placement==="above")} onClick={()=>updateMultiItem(item.id,"placement","above")}>↑ 上に積む</label>
                        </div>
                        {item.placement === "above" && (
                          <div style={{marginBottom:8}}>
                            <FLabel c="横位置"/>
                            <div style={{display:"flex",gap:6}}>
                              <label style={rbStyle((item.hAlign??"left")==="left")}   onClick={()=>updateMultiItem(item.id,"hAlign","left")}>左揃え</label>
                              <label style={rbStyle((item.hAlign??"left")==="center")} onClick={()=>updateMultiItem(item.id,"hAlign","center")}>中央</label>
                              <label style={rbStyle((item.hAlign??"left")==="right")}  onClick={()=>updateMultiItem(item.id,"hAlign","right")}>右揃え</label>
                            </div>
                          </div>
                        )}
                        <FLabel c="前のゾーンとの隙間 (mm)"/>
                        <input type="number" min={0} step={0.5} value={item.gapBefore ?? 0}
                          onChange={e=>updateMultiItem(item.id,"gapBefore",Math.max(0,Number(e.target.value)))}
                          className="imp-input"/>
                      </div>
                    )}
                  </div>
                );
              })}
              <div style={{marginTop:8}}>
                <FLabel c="ゾーン間の隙間 (mm)"/>
                {inp(zoneGap,setZoneGap,0)}
              </div>
            </Card>
          )}

          {/* 余白・送り設定 */}
          <Card>
            <SLabel c="余白・送り設定（mm）"/>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12}}>
              <div><FLabel c="クワエ（下部）"/>{inp(kuwae,setKuwae,0)}</div>
              <div><FLabel c="クワエ尻（上部）"/>{inp(kuwaeJiri,setKuwaeJiri,0)}</div>
              <div><FLabel c="左右余白"/>{inp(marginLR,setMarginLR,0)}</div>
              <div></div>
              <div><FLabel c="ドブ（余白）[←→] 横"/>{inp(gutterH,setGutterH,0)}</div>
              <div><FLabel c="ドブ（余白）[↓↑] 縦"/>{inp(gutterV,setGutterV,0)}</div>
            </div>
            {impositionMode==="single"&&(nColGaps>0||nRowGaps>0)&&(
              <div style={{borderTop:"1px solid #F1F5F9",paddingTop:10}}>
                <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
                  <span style={{fontSize:11,color:"#64748B",fontWeight:500}}>コマ間 個別設定</span>
                  <label style={rbStyle(gutterMode==="uniform")} onClick={()=>setGutterMode("uniform")}>均一</label>
                  <label style={rbStyle(gutterMode==="custom")} onClick={switchToCustomGutter}>個別</label>
                </div>
                {gutterMode==="custom"&&(
                  <div>
                    {nColGaps>0&&(
                      <div style={{marginBottom:8}}>
                        <FLabel c={`列間（${nColGaps}箇所）mm`}/>
                        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                          {activeColGutters.map((g,i)=>(
                            <div key={i} style={{textAlign:"center"}}>
                              <div style={{fontSize:10,color:"#94A3B8",marginBottom:2}}>{i+1}番目</div>
                              <input type="number" min={0} step={0.5} value={g} onChange={e=>updateColGutter(i,Number(e.target.value))} className="imp-input" style={{width:64}}/>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {nRowGaps>0&&(
                      <div>
                        <FLabel c={`行間（${nRowGaps}箇所）mm`}/>
                        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                          {activeRowGutters.map((g,i)=>(
                            <div key={i} style={{textAlign:"center"}}>
                              <div style={{fontSize:10,color:"#94A3B8",marginBottom:2}}>{i+1}番目</div>
                              <input type="number" min={0} step={0.5} value={g} onChange={e=>updateRowGutter(i,Number(e.target.value))} className="imp-input" style={{width:64}}/>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {(result||multiLayout)&&(
              <div style={{fontSize:11,color:"#94A3B8",marginTop:8,paddingTop:8,borderTop:"1px solid #F1F5F9"}}>
                有効面積：{result?result.usableW:multiLayout?.usableW} × {result?result.usableH:multiLayout?.usableH} mm
              </div>
            )}
          </Card>
        </div>

        {/* ── 右：結果パネル（固定表示） ── */}
        <div style={{display:"flex",flexDirection:"column",gap:12,height:"100%",overflowY:"auto",paddingBottom:16}}>

          {/* ── 単品モード結果 ── */}
          {impositionMode==="single" && (
            result ? (
              <>
                <Card>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
                    <div>
                      <div style={{fontSize:11,color:"#64748B",marginBottom:2}}>指定面付け — 絵柄{manualRotated?"横置き（90°）":"縦置き"}</div>
                      <div style={{display:"flex",alignItems:"baseline",gap:10}}>
                        <span style={{fontSize:36,fontWeight:700,lineHeight:1,color:"#0F172A"}}>{manualCount}</span>
                        <span style={{fontSize:16,color:"#64748B"}}>面</span>
                        <span style={{fontSize:14,color:"#475569"}}>横 {clampedCols} × 縦 {clampedRows}</span>
                        <span style={{fontSize:11,color:"#94A3B8"}}>（最大: 横{result.normal.cols} × 縦{result.normal.rows}）</span>
                      </div>
                    </div>
                    {manualCount>0&&(
                      <div style={{textAlign:"right"}}>
                        <div style={{fontSize:11,color:"#64748B",marginBottom:2}}>必要用紙</div>
                        <div><span style={{fontSize:28,fontWeight:700}}>{Math.ceil(copies/manualCount).toLocaleString()}</span><span style={{fontSize:13,color:"#64748B",marginLeft:4}}>枚</span><span style={{fontSize:11,color:"#94A3B8",marginLeft:4}}>/{copies.toLocaleString()}部</span></div>
                        <div style={{fontSize:11,color:"#94A3B8"}}>余り {(Math.ceil(copies/manualCount)*manualCount-copies).toLocaleString()}部</div>
                      </div>
                    )}
                  </div>
                  <div style={{height:5,background:"#F1F5F9",borderRadius:3,overflow:"hidden",marginBottom:4}}>
                    <div style={{height:"100%",width:`${Math.min(manualYield,100).toFixed(1)}%`,background:"#3B82F6",borderRadius:3}}/>
                  </div>
                  <div style={{fontSize:11,color:"#94A3B8"}}>歩留まり {manualYield.toFixed(1)}%</div>
                </Card>

                <Card>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
                    <div style={{display:"flex",alignItems:"center",gap:12}}>
                      <SLabel c="レイアウトプレビュー"/>
                      <label style={{display:"flex",alignItems:"center",gap:6,fontSize:12,color:"#475569",cursor:"pointer",marginBottom:8}}>
                        <input type="checkbox" checked={centerLayout} onChange={e=>setCenterLayout(e.target.checked)} disabled={offsetMode==="manual"} style={{width:14,height:14}}/>
                        センターに配置
                      </label>
                    </div>
                    <div style={{display:"flex",gap:6,marginBottom:8}}>
                      {[["PNG","png"],["JPEG","jpeg"],["PDF","pdf"]].map(([label,fmt])=>(
                        <button key={fmt} onClick={()=>exportImage(fmt)} style={{fontSize:11,padding:"4px 10px",border:"1.5px solid #CBD5E1",borderRadius:5,background:"#F8FAFC",color:"#475569",cursor:"pointer",fontWeight:500}}>⬇ {label}</button>
                      ))}
                    </div>
                  </div>
                  {art&&(
                    <div style={{marginBottom:8,padding:"6px 10px",background:"#EFF6FF",borderRadius:6,border:"1px solid #BFDBFE",display:"flex",flexWrap:"wrap",alignItems:"center",gap:8}}>
                      <label style={{display:"flex",alignItems:"center",gap:5,fontSize:12,color:"#1E3A8A",cursor:"pointer",fontWeight:600}}>
                        <input type="checkbox" checked={showArt} onChange={e=>setShowArt(e.target.checked)} style={{width:14,height:14}}/>絵柄を表示
                      </label>
                      {showArt&&ink.arts["裏"]&&<>
                        <span style={{fontSize:11,color:"#64748B",marginLeft:6}}>面</span>
                        {["表","裏"].map(sd=><label key={sd} style={rbStyle((ink.arts[artSide]?artSide:"表")===sd)} onClick={()=>setArtSide(sd)}>{sd}</label>)}
                      </>}
                      {showArt&&<>
                        <span style={{fontSize:11,color:"#64748B",marginLeft:6}}>横置きの回転</span>
                        <label style={rbStyle(artDir==="cw")} onClick={()=>setArtDir("cw")}>↻ 右回り</label>
                        <label style={rbStyle(artDir==="ccw")} onClick={()=>setArtDir("ccw")}>↺ 左回り</label>
                      </>}
                    </div>
                  )}
                  <div style={{marginBottom:10,padding:"8px 10px",background:"#F8FAFC",borderRadius:6,border:"1px solid #E2E8F0"}}>
                    <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:offsetMode==="manual"?10:0}}>
                      <span style={{fontSize:11,color:"#64748B",fontWeight:500}}>空き調整</span>
                      <label style={rbStyle(offsetMode==="auto")} onClick={()=>setOffsetMode("auto")}>自動</label>
                      <label style={rbStyle(offsetMode==="manual")} onClick={()=>setOffsetMode("manual")}>手動</label>
                    </div>
                    {offsetMode==="manual"&&(
                      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:6}}>
                        <div><FLabel c="左空き (mm)"/><input type="number" min={0} step={0.5} value={offsetXmm} onChange={e=>setOffsetXmm(Math.max(0,Number(e.target.value)))} className="imp-input"/>{spareCalc&&<div style={{fontSize:10,color:"#94A3B8",marginTop:2}}>右: {spareCalc.rightMm}mm</div>}</div>
                        <div><FLabel c="右空き (mm)"/><input type="number" min={0} step={0.5} value={spareCalc?spareCalc.rightMm:0} onChange={e=>{if(spareCalc)setOffsetXmm(Math.max(0,spareCalc.spareW-Number(e.target.value)));}} className="imp-input"/></div>
                        <div><FLabel c="上空き (mm)"/><input type="number" min={0} step={0.5} value={offsetYmm} onChange={e=>setOffsetYmm(Math.max(0,Number(e.target.value)))} className="imp-input"/>{spareCalc&&<div style={{fontSize:10,color:"#94A3B8",marginTop:2}}>下: {spareCalc.bottomMm}mm</div>}</div>
                        <div><FLabel c="下空き (mm)"/><input type="number" min={0} step={0.5} value={spareCalc?spareCalc.bottomMm:0} onChange={e=>{if(spareCalc)setOffsetYmm(Math.max(0,spareCalc.spareH-Number(e.target.value)));}} className="imp-input"/></div>
                      </div>
                    )}
                  </div>
                  <div style={{fontSize:10,color:"#94A3B8",marginBottom:8,display:"flex",flexWrap:"wrap",gap:"4px 12px"}}>
                    <span style={{display:"flex",alignItems:"center",gap:4}}><span style={{display:"inline-block",width:10,height:10,border:"1.5px solid #E24B4A"}}/>赤枠＝全紙</span>
                    <span style={{display:"flex",alignItems:"center",gap:4}}><span style={{display:"inline-block",width:10,height:10,background:"#E8ECF0",border:"0.5px solid #64748B"}}/>仕上がり</span>
                    <span style={{display:"flex",alignItems:"center",gap:4}}><span style={{display:"inline-block",width:10,height:10,background:"#F59E0B",opacity:0.5}}/>空き</span>
                    <span style={{display:"flex",alignItems:"center",gap:4}}>
                      {effectiveGrain==="tate" ? <svg width={14} height={10}><line x1={0} y1={3} x2={14} y2={3} stroke="#94A3B8" strokeWidth={1}/><line x1={0} y1={7} x2={14} y2={7} stroke="#94A3B8" strokeWidth={1}/></svg> : <svg width={10} height={14}><line x1={3} y1={0} x2={3} y2={14} stroke="#94A3B8" strokeWidth={1}/><line x1={7} y1={0} x2={7} y2={14} stroke="#94A3B8" strokeWidth={1}/></svg>}
                      {effectiveGrain==="tate"?"タテ目":"ヨコ目"}
                    </span>
                  </div>
                  <LayoutPreview paperW={paperW} paperH={paperH} result={result} rotated={manualRotated} bleed={bleed} kuwae={kuwae} kuwaeJiri={kuwaeJiri} marginLR={marginLR} gutterH={gutterH} gutterV={gutterV} centerLayout={centerLayout} manualCols={clampedCols} manualRows={clampedRows} showWarning={manualBase&&(manualCols>manualBase.cols||manualRows>manualBase.rows)} maxCols={manualBase?manualBase.cols:0} maxRows={manualBase?manualBase.rows:0} svgRef={svgRef} spareCalc={spareCalc} colGutters={activeColGutters} rowGutters={activeRowGutters} grain={effectiveGrain} art={showArt?art:null} artDir={artDir}/>
                </Card>

                {candLayout && <PaperCandidates layout={candLayout} current={{ paperW, paperH, grainHoriz: effectiveGrain==="tate" }} onApply={applyCandidate}/>}

                {(() => { const sd = ink.arts[artSide] ? artSide : "表"; const pg = (ink.sides.find(([x]) => x === sd) || [])[1];
                  return pg && pg.seps && manualBase ? <SheetPlates page={pg} side={sd} cells={sheetCells} cellW={manualBase.effW} cellH={manualBase.effH} paperW={paperW} paperH={paperH} artDir={artDir}/> : null; })()}

                <Card>
                  <SLabel c="自動計算（最大面数）比較"/>
                  <table style={{width:"100%",fontSize:12,borderCollapse:"collapse"}}>
                    <thead><tr>
                      <th style={{textAlign:"left",color:"#94A3B8",fontWeight:400,paddingBottom:6,borderBottom:"1px solid #F1F5F9"}}></th>
                      <th style={{textAlign:"right",color:"#94A3B8",fontWeight:400,paddingBottom:6,borderBottom:"1px solid #F1F5F9"}}>絵柄 縦置き</th>
                      <th style={{textAlign:"right",color:"#94A3B8",fontWeight:400,paddingBottom:6,borderBottom:"1px solid #F1F5F9"}}>絵柄 横置き（90°）</th>
                    </tr></thead>
                    <tbody>
                      {[["面数（最大）",`${result.normal.count}面`,`${result.rotated.count}面`],["配列",`横${result.normal.cols}×縦${result.normal.rows}`,`横${result.rotated.cols}×縦${result.rotated.rows}`],["歩留まり",`${result.normal.yield.toFixed(1)}%`,`${result.rotated.yield.toFixed(1)}%`],["必要用紙",result.normal.count>0?`${Math.ceil(copies/result.normal.count).toLocaleString()}枚`:"―",result.rotated.count>0?`${Math.ceil(copies/result.rotated.count).toLocaleString()}枚`:"―"],["余り",result.normal.count>0?`${(Math.ceil(copies/result.normal.count)*result.normal.count-copies).toLocaleString()}部`:"―",result.rotated.count>0?`${(Math.ceil(copies/result.rotated.count)*result.rotated.count-copies).toLocaleString()}部`:"―"]].map(([lbl,a,b])=>(
                        <tr key={lbl}><td style={{color:"#475569",padding:"6px 0",borderBottom:"1px solid #F8FAFC"}}>{lbl}</td><td style={{textAlign:"right",padding:"6px 0",borderBottom:"1px solid #F8FAFC",fontWeight:bestMode==="normal"?600:400}}>{a}</td><td style={{textAlign:"right",padding:"6px 0",borderBottom:"1px solid #F8FAFC",fontWeight:bestMode==="rotated"?600:400}}>{b}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </Card>

                <InkPanel ink={ink} designW={designW} designH={designH} bleed={bleed} faces={manualCount} copies={copies} paperW={paperW} paperH={paperH}
                  onApplySize={(w,h)=>{ setDesignW(w); setDesignH(h); }}/>
              </>
            ) : (
              <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:200,color:"#94A3B8",fontSize:13}}>左の入力を確認してください</div>
            )
          )}

          {/* ── 複数絵柄モード結果 ── */}
          {impositionMode==="multi" && multiLayout && (
            <>
              {/* 全体サマリー */}
              <Card>
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
                  <div>
                    <div style={{fontSize:11,color:"#64748B",marginBottom:4}}>複数絵柄 付け合わせ</div>
                    <div style={{display:"flex",alignItems:"baseline",gap:8}}>
                      <span style={{fontSize:11,color:multiLayout.fits?"#16A34A":"#DC2626",fontWeight:600,background:multiLayout.fits?"#F0FDF4":"#FEF2F2",padding:"2px 10px",borderRadius:4}}>
                        {multiLayout.fits ? "✓ 紙に収まります" : "✗ 収まりません"}
                      </span>
                      <span style={{fontSize:12,color:"#64748B"}}>使用高さ: {multiLayout.totalZonesH.toFixed(1)}mm / 有効: {multiLayout.usableH}mm</span>
                    </div>
                  </div>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:11,color:"#64748B",marginBottom:2}}>必要用紙（最大）</div>
                    <div><span style={{fontSize:28,fontWeight:700}}>{multiLayout.maxSheets.toLocaleString()}</span><span style={{fontSize:13,color:"#64748B",marginLeft:4}}>枚</span></div>
                    <div style={{fontSize:11,color:"#94A3B8"}}>最も多く必要な絵柄が基準</div>
                  </div>
                </div>
                {/* 残り高さバー */}
                <div style={{height:6,background:"#F1F5F9",borderRadius:3,overflow:"hidden",marginBottom:4}}>
                  <div style={{height:"100%",width:`${Math.min(100,multiLayout.totalZonesH/multiLayout.usableH*100).toFixed(1)}%`,background:multiLayout.fits?"#3B82F6":"#EF4444",borderRadius:3}}/>
                </div>
                <div style={{fontSize:11,color:"#94A3B8"}}>
                  余白: {multiLayout.spareH.toFixed(1)}mm（有効高さの{multiLayout.usableH>0?(multiLayout.spareH/multiLayout.usableH*100).toFixed(1):0}%）
                </div>
              </Card>

              {/* プレビュー */}
              <Card>
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
                  <SLabel c="レイアウトプレビュー"/>
                  <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                    {multiLayout.zones.map((zone,zi)=>(
                      <span key={zone.id} style={{display:"flex",alignItems:"center",gap:4,fontSize:11}}>
                        <span style={{display:"inline-block",width:10,height:10,background:zone.color.fill,border:`1.5px solid ${zone.color.stroke}`,borderRadius:2}}/>
                        {zone.name}
                      </span>
                    ))}
                  </div>
                </div>
                <MultiLayoutPreview paperW={paperW} paperH={paperH} multiLayout={multiLayout} kuwae={kuwae} kuwaeJiri={kuwaeJiri} marginLR={marginLR} gutterH={gutterH} gutterV={gutterV} zoneGap={zoneGap} grain={effectiveGrain}/>
              </Card>

              {/* 絵柄別結果 */}
              <Card>
                <SLabel c="絵柄別 結果"/>
                <table style={{width:"100%",fontSize:12,borderCollapse:"collapse"}}>
                  <thead><tr>
                    <th style={{textAlign:"left",color:"#94A3B8",fontWeight:400,paddingBottom:8,borderBottom:"1px solid #F1F5F9"}}>絵柄</th>
                    <th style={{textAlign:"right",color:"#94A3B8",fontWeight:400,paddingBottom:8,borderBottom:"1px solid #F1F5F9"}}>サイズ</th>
                    <th style={{textAlign:"right",color:"#94A3B8",fontWeight:400,paddingBottom:8,borderBottom:"1px solid #F1F5F9"}}>面付け</th>
                    <th style={{textAlign:"right",color:"#94A3B8",fontWeight:400,paddingBottom:8,borderBottom:"1px solid #F1F5F9"}}>必要枚数</th>
                    <th style={{textAlign:"right",color:"#94A3B8",fontWeight:400,paddingBottom:8,borderBottom:"1px solid #F1F5F9"}}>余り</th>
                  </tr></thead>
                  <tbody>
                    {multiLayout.zones.map((zone,zi)=>(
                      <tr key={zone.id}>
                        <td style={{padding:"8px 0",borderBottom:"1px solid #F8FAFC"}}>
                          <div style={{display:"flex",alignItems:"center",gap:6}}>
                            <span style={{display:"inline-block",width:10,height:10,background:zone.color.fill,border:`1.5px solid ${zone.color.stroke}`,borderRadius:2}}/>
                            <span style={{fontWeight:500}}>{zone.name}</span>
                          </div>
                        </td>
                        <td style={{textAlign:"right",padding:"8px 0",borderBottom:"1px solid #F8FAFC",color:"#64748B"}}>{zone.dW}×{zone.dH}mm{zone.bleed>0?<span style={{color:"#94A3B8",fontSize:10}}> +{zone.bleed}</span>:""}</td>
                        <td style={{textAlign:"right",padding:"8px 0",borderBottom:"1px solid #F8FAFC"}}>横{zone.cols}×縦{zone.rows}<span style={{color:"#94A3B8",marginLeft:4}}>={zone.count}面</span></td>
                        <td style={{textAlign:"right",padding:"8px 0",borderBottom:"1px solid #F8FAFC",fontWeight:zone.sheetsNeeded===multiLayout.maxSheets?600:400,color:zone.sheetsNeeded===multiLayout.maxSheets?"#0F172A":"#475569"}}>
                          {zone.sheetsNeeded.toLocaleString()}枚
                          <div style={{fontSize:10,color:"#94A3B8"}}>{zone.copies.toLocaleString()}部</div>
                        </td>
                        <td style={{textAlign:"right",padding:"8px 0",borderBottom:"1px solid #F8FAFC",color:"#94A3B8",fontSize:11}}>
                          {zone.sheetsNeeded===multiLayout.maxSheets ? (
                            <span style={{color:"#F59E0B",fontWeight:500}}>基準</span>
                          ) : (
                            `+${(multiLayout.maxSheets*zone.count-zone.copies).toLocaleString()}部`
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {multiLayout.maxSheets>0&&(
                  <div style={{marginTop:10,padding:"8px 12px",background:"#F8FAFC",borderRadius:6,fontSize:12,color:"#475569"}}>
                    💡 <b>必要用紙 {multiLayout.maxSheets.toLocaleString()}枚</b>で全絵柄を印刷できます。「基準」以外の絵柄は余りが発生します。
                  </div>
                )}
              </Card>
            </>
          )}

          {impositionMode==="multi"&&!multiLayout&&(
            <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:200,color:"#94A3B8",fontSize:13}}>左の設定を確認してください</div>
          )}
        </div>
      </div>
    </div>
  );
}
