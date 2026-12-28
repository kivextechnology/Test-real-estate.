import { useEffect, useRef } from 'react';

export function WaveCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId = 0;
    let step = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawBand = (
      centerY: number,
      linesCount: number,
      lineSpacing: number,
      ampMultiplier: number,
      stops: Array<[number, string]>
    ) => {
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      for (const [offset, color] of stops) {
        gradient.addColorStop(offset, color);
      }
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 1.25;

      for (let i = 0; i < linesCount; i++) {
        const lineOffset = (i - linesCount / 2) * lineSpacing;
        const phaseOffset = i * 0.085;
        const amp = (32 + Math.sin(step * 0.7 + i * 0.12) * 12) * ampMultiplier;

        ctx.beginPath();
        for (let x = 0; x <= width; x += 4) {
          const envelope = Math.sin((x / width) * Math.PI);
          const wave1 = Math.sin(x * 0.006 + step + phaseOffset) * amp;
          const wave2 =
            Math.cos(x * 0.003 - step * 0.65 + i * 0.06) * (18 * ampMultiplier);
          const y = centerY + lineOffset + (wave1 + wave2) * envelope;

          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      step += 0.012;

      const isPortrait = height > width;
      if (isPortrait) {
        drawBand(height * 0.16, 20, 4.8, 0.85, [
          [0, 'rgba(45, 95, 199, 0.85)'],
          [0.5, 'rgba(74, 122, 232, 0.75)'],
          [1, 'rgba(232, 182, 42, 0.65)'],
        ]);
        drawBand(height * 0.86, 22, 5.0, 0.95, [
          [0, 'rgba(74, 122, 232, 0.65)'],
          [0.5, 'rgba(232, 182, 42, 0.85)'],
          [1, 'rgba(198, 148, 50, 0.85)'],
        ]);
      } else {
        drawBand(height * 0.52, 28, 5.2, 1.0, [
          [0, 'rgba(45, 95, 199, 0.75)'],
          [0.5, 'rgba(74, 122, 232, 0.6)'],
          [1, 'rgba(198, 148, 50, 0.7)'],
        ]);
      }

      animationFrameId = requestAnimationFrame(render);
    };

    resize();
    window.addEventListener('resize', resize);
    animationFrameId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none opacity-90 z-0"
    />
  );
}
