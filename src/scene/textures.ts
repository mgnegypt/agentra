import * as THREE from 'three';
import type { OfficeSnapshot } from '../data/types.ts';

function configureTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function createRoomLabelTexture(label: string, accentHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx !== null) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(25, 23, 27, 0.88)';
    ctx.beginPath();
    ctx.roundRect(12, 12, canvas.width - 24, canvas.height - 24, 18);
    ctx.fill();

    ctx.strokeStyle = `#${accentHex.toString(16).padStart(6, '0')}`;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2ead8';
    ctx.font = '600 40px "IBM Plex Sans Arabic", "Amiri", sans-serif';
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);
  }
  return configureTexture(canvas);
}

export function createNameTagTexture(text: string, accentHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx !== null) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(25, 23, 27, 0.92)';
    ctx.beginPath();
    ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 16);
    ctx.fill();

    ctx.strokeStyle = `#${accentHex.toString(16).padStart(6, '0')}`;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2ead8';
    ctx.font = '600 32px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  }
  return configureTexture(canvas);
}

function truncateLine(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
}

export function createTaskBoardTexture(snapshot: OfficeSnapshot): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  if (ctx !== null) {
    // Deep slate backing with gold border accents
    ctx.fillStyle = '#1e1c21';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#d29f22';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    ctx.fillStyle = 'rgba(93, 0, 24, 0.45)';
    ctx.fillRect(24, 24, canvas.width - 48, 102);

    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';

    // Header title
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2ead8';
    ctx.font = '700 40px "Amiri", "IBM Plex Sans Arabic", serif';
    const headerTitle =
      snapshot.source === 'demo' ? 'لوحة مهام اليوم · تجريبي' : 'لوحة مهام اليوم';
    ctx.fillText(headerTitle, canvas.width / 2, 56);

    // Quick stats row centered cleanly below the title
    ctx.fillStyle = '#d29f22';
    ctx.font = '600 22px "IBM Plex Sans Arabic", sans-serif';
    const summary = `مفتوحة: ${String(snapshot.stats.openTasks)}  ·  متحقق: ${String(snapshot.stats.verifiedDone)}  ·  متعطل: ${String(snapshot.stats.blockedCount)}`;
    ctx.fillText(summary, canvas.width / 2, 98);

    const visibleTasks = snapshot.tasks.filter((task) => !task.isMeeting).slice(0, 4);
    if (visibleTasks.length === 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#c8bfa9';
      ctx.font = '500 34px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText('مفيش مهام. افتح Issue جديد', canvas.width / 2, 238);
    } else {
      visibleTasks.forEach((task, index) => {
        const y = 166 + index * 50;
        ctx.fillStyle = index % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.015)';
        ctx.fillRect(42, y - 22, canvas.width - 84, 44);

        const dotColor =
          task.lastAction === 'blocked'
            ? '#e5484d'
            : task.lastAction === 'done' && task.lastStatus === 'verified'
              ? '#d29f22'
              : task.lastAction === 'review'
                ? '#5ca4e6'
                : '#f2ead8';

        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(canvas.width - 64, y, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.textAlign = 'right';
        ctx.fillStyle = '#f2ead8';
        ctx.font = '500 27px "IBM Plex Sans Arabic", sans-serif';
        const line = `#${String(task.number)}  ${truncateLine(task.title, 44)}`;
        ctx.fillText(line, canvas.width - 86, y + 1);

        if (task.assignedAgent !== null) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#d29f22';
          ctx.font = '500 22px "IBM Plex Sans Arabic", sans-serif';
          ctx.fillText(task.assignedAgent, 60, y + 1);
        }
      });
    }
  }

  return configureTexture(canvas);
}
