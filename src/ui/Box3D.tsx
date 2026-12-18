import type { CSSProperties, ReactNode } from 'react';

interface Props {
  /** Centre of the footprint, in stage units. */
  x: number;
  y: number;
  /** Footprint width and depth, and height above the surface. */
  w: number;
  d: number;
  h: number;
  className?: string;
  /** Extra content placed on the top face. */
  top?: ReactNode;
  children?: ReactNode;
}

/**
 * A solid box standing on the stage, built from five CSS faces.
 * Faces take their look from the class name: .box-top, .box-side.
 */
export function Box3D({ x, y, w, d, h, className = '', top, children }: Props) {
  const root: CSSProperties = {
    position: 'absolute',
    left: x - w / 2,
    top: y - d / 2,
    width: w,
    height: d,
    transformStyle: 'preserve-3d',
  };
  const wall = (style: CSSProperties, side: string) => (
    <div className={`box-side box-${side}`} style={{ position: 'absolute', ...style }} />
  );
  return (
    <div className={`box3 ${className}`} style={root}>
      {wall({ left: 0, top: 0, width: w, height: h, transformOrigin: '50% 0', transform: 'rotateX(90deg)' }, 'far')}
      {wall({ left: 0, top: 0, width: h, height: d, transformOrigin: '0 50%', transform: 'rotateY(-90deg)' }, 'left')}
      {wall({ left: w, top: 0, width: h, height: d, transformOrigin: '0 50%', transform: 'rotateY(-90deg)' }, 'right')}
      {wall({ left: 0, top: d, width: w, height: h, transformOrigin: '50% 0', transform: 'rotateX(90deg)' }, 'near')}
      <div className="box-top" style={{ position: 'absolute', inset: 0, transform: `translateZ(${h}px)` }}>
        {top}
      </div>
      {children}
    </div>
  );
}
