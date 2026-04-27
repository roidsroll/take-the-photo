const video = document.getElementById('video');
const captureBtn = document.getElementById('capture-btn');
const captureCanvas = document.getElementById('capture-canvas');
const flash = document.getElementById('flash');
const cameraUI = document.getElementById('camera-ui');
const previewUI = document.getElementById('preview-ui');
const previewImg = document.getElementById('preview-img');
const retakeBtn = document.getElementById('retake-btn');
const downloadBtn = document.getElementById('download-btn');
const emojiDrawer = document.getElementById('emoji-drawer');
const openEmojiBtn = document.getElementById('open-emoji-picker');
const addMoreEmojiBtn = document.getElementById('add-more-emoji');
const emojiList = document.getElementById('emoji-list');
const stickerWorkspace = document.getElementById('sticker-workspace');
const switchCameraBtn = document.getElementById('switch-camera');
const countdownOverlay = document.getElementById('countdown-overlay');
const countdownText = document.getElementById('countdown-text');

let stream;
let currentFacingMode = 'environment';
let stickers = [];
let activeSticker = null;
let currentFilter = 'none';
let capturedImages = [];
let targetShotCount = 1;
let currentTimer = 0;

const emojis = ['😊', '😂', '😍', '😎', '🔥', '✨', '❤️', '🌈', '🍕', '🎉', '🐱', '🐶', '🦄', '🚀', '⭐', '🍦', '🍩', '🥑', '👻', '👑'];

// Initialize Camera
async function initCamera() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
    try {
        stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: currentFacingMode },
            audio: false
        });
        video.srcObject = stream;
    } catch (err) {
        console.error("Camera error:", err);
        alert("Could not access camera.");
    }
}

// Settings Handlers
document.querySelectorAll('.timer-opt').forEach(btn => {
    btn.onclick = () => {
        currentTimer = parseInt(btn.dataset.time);
        document.querySelectorAll('.timer-opt').forEach(b => {
            b.classList.remove('active-opt', 'text-white');
            b.classList.add('text-white/60');
        });
        btn.classList.add('active-opt', 'text-white');
        btn.classList.remove('text-white/60');
    };
});

document.querySelectorAll('.mode-opt').forEach(btn => {
    btn.onclick = () => {
        targetShotCount = parseInt(btn.dataset.shots);
        document.querySelectorAll('.mode-opt').forEach(b => {
            b.classList.remove('active-opt', 'text-white');
            b.classList.add('text-white/60');
        });
        btn.classList.add('active-opt', 'text-white');
        btn.classList.remove('text-white/60');
    };
});

// Capture Sequence Logic
captureBtn.onclick = async () => {
    capturedImages = [];
    cameraUI.classList.add('pointer-events-none');
    
    for (let i = 0; i < targetShotCount; i++) {
        if (currentTimer > 0) {
            await runCountdown(currentTimer);
        }
        await takeSingleShot();
        if (i < targetShotCount - 1) {
            await new Promise(r => setTimeout(r, 500)); // Short pause between shots
        }
    }
    
    showFinalPreview();
    cameraUI.classList.remove('pointer-events-none');
};

async function runCountdown(seconds) {
    countdownOverlay.classList.remove('hidden');
    for (let i = seconds; i > 0; i--) {
        countdownText.textContent = i;
        await new Promise(r => setTimeout(r, 1000));
    }
    countdownOverlay.classList.add('hidden');
}

async function takeSingleShot() {
    // Flash effect
    flash.classList.add('flash-active');
    setTimeout(() => flash.classList.remove('flash-active'), 100);

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = video.videoWidth;
    tempCanvas.height = video.videoHeight;
    const ctx = tempCanvas.getContext('2d');
    ctx.drawImage(video, 0, 0);
    
    capturedImages.push(tempCanvas.toDataURL('image/jpeg'));
}

function showFinalPreview() {
    if (targetShotCount === 1) {
        previewImg.src = capturedImages[0];
    } else {
        generateCollage(capturedImages);
    }
    cameraUI.classList.add('hidden');
    previewUI.classList.remove('hidden');
}

function generateCollage(images) {
    const canvas = document.createElement('canvas');
    // Assuming 4 images for a 2x2 grid
    const w = video.videoWidth;
    const h = video.videoHeight;
    canvas.width = w * 2;
    canvas.height = h * 2;
    const ctx = canvas.getContext('2d');

    const imgEls = images.map(src => {
        const img = new Image();
        img.src = src;
        return img;
    });

    // Wait for all images to load (simple approach)
    setTimeout(() => {
        ctx.drawImage(imgEls[0], 0, 0, w, h);
        ctx.drawImage(imgEls[1], w, 0, w, h);
        ctx.drawImage(imgEls[2], 0, h, w, h);
        ctx.drawImage(imgEls[3], w, h, w, h);
        previewImg.src = canvas.toDataURL('image/jpeg');
    }, 100);
}

// Filters
document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.onclick = () => {
        currentFilter = btn.dataset.filter;
        previewImg.style.filter = currentFilter;
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('bg-blue-500'));
        btn.classList.add('bg-blue-500');
    };
});

// Sticker Management
function addSticker(emoji) {
    const stickerEl = document.createElement('div');
    stickerEl.className = 'sticker active touch-none';
    stickerEl.textContent = emoji;
    
    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'sticker-handle handle-br';
    stickerEl.appendChild(resizeHandle);

    const rotateHandle = document.createElement('div');
    rotateHandle.className = 'sticker-handle handle-tr';
    stickerEl.appendChild(rotateHandle);

    const deleteHandle = document.createElement('div');
    deleteHandle.className = 'sticker-handle handle-tl flex items-center justify-center text-[10px] text-white font-bold';
    deleteHandle.innerHTML = '✕';
    stickerEl.appendChild(deleteHandle);

    stickerWorkspace.appendChild(stickerEl);

    const sticker = {
        el: stickerEl,
        x: window.innerWidth / 2 - 40,
        y: window.innerHeight / 2 - 40,
        scale: 1,
        rotation: 0
    };

    deleteHandle.onclick = (e) => {
        e.stopPropagation();
        stickerEl.remove();
        stickers = stickers.filter(s => s !== sticker);
    };

    stickers.push(sticker);
    setActiveSticker(sticker);
    updateStickerTransform(sticker);

    let isDragging = false, isResizing = false, isRotating = false;
    let startX, startY, startScale, startAngle;

    const onPointerDown = (e) => {
        setActiveSticker(sticker);
        e.stopPropagation();
        const p = e.touches ? e.touches[0] : e;
        if (e.target === resizeHandle) {
            isResizing = true; startX = p.clientX; startScale = sticker.scale;
        } else if (e.target === rotateHandle) {
            isRotating = true;
            const r = stickerEl.getBoundingClientRect();
            startAngle = Math.atan2(p.clientY - (r.top + r.height/2), p.clientX - (r.left + r.width/2)) - sticker.rotation;
        } else {
            isDragging = true; startX = p.clientX - sticker.x; startY = p.clientY - sticker.y;
        }
    };

    const onPointerMove = (e) => {
        if (!isDragging && !isResizing && !isRotating) return;
        e.preventDefault();
        const p = e.touches ? e.touches[0] : e;
        if (isDragging) {
            sticker.x = p.clientX - startX; sticker.y = p.clientY - startY;
        } else if (isResizing) {
            sticker.scale = Math.max(0.5, startScale + (p.clientX - startX) / 100);
        } else if (isRotating) {
            const r = stickerEl.getBoundingClientRect();
            sticker.rotation = Math.atan2(p.clientY - (r.top + r.height/2), p.clientX - (r.left + r.width/2)) - startAngle;
        }
        updateStickerTransform(sticker);
    };

    const onPointerUp = () => { isDragging = isResizing = isRotating = false; };

    stickerEl.addEventListener('mousedown', onPointerDown);
    stickerEl.addEventListener('touchstart', onPointerDown, { passive: false });
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('touchmove', onPointerMove, { passive: false });
    window.addEventListener('mouseup', onPointerUp);
    window.addEventListener('touchend', onPointerUp);
}

function setActiveSticker(s) {
    if (activeSticker) activeSticker.el.classList.remove('active');
    activeSticker = s;
    if (activeSticker) activeSticker.el.classList.add('active');
}

function updateStickerTransform(s) {
    s.el.style.transform = `translate(${s.x}px, ${s.y}px) scale(${s.scale}) rotate(${s.rotation}rad)`;
}

// Download with stickers and filters
downloadBtn.onclick = async () => {
    setActiveSticker(null);
    const finalCanvas = document.createElement('canvas');
    const previewRect = previewImg.getBoundingClientRect();
    
    // We use the natural dimensions of the generated preview (whether single or collage)
    finalCanvas.width = previewImg.naturalWidth;
    finalCanvas.height = previewImg.naturalHeight;
    const ctx = finalCanvas.getContext('2d');
    
    ctx.filter = currentFilter === 'none' ? 'none' : currentFilter;
    ctx.drawImage(previewImg, 0, 0);
    ctx.filter = 'none';

    const scaleX = finalCanvas.width / previewRect.width;
    const scaleY = finalCanvas.height / previewRect.height;

    stickers.forEach(s => {
        const r = s.el.getBoundingClientRect();
        const relX = (r.left - previewRect.left) * scaleX;
        const relY = (r.top - previewRect.top) * scaleY;
        const relW = r.width * scaleX;
        const relH = r.height * scaleY;

        ctx.save();
        ctx.translate(relX + relW/2, relY + relH/2);
        ctx.rotate(s.rotation);
        ctx.font = `${relH * 0.8}px serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(s.el.textContent, 0, 0);
        ctx.restore();
    });

    const link = document.createElement('a');
    link.download = `snap-${Date.now()}.png`;
    link.href = finalCanvas.toDataURL('image/png');
    link.click();
};

// UI Helpers
retakeBtn.onclick = () => {
    previewUI.classList.add('hidden');
    cameraUI.classList.remove('hidden');
    stickerWorkspace.innerHTML = '';
    stickers = [];
};

function openDrawer() { emojiDrawer.classList.add('open'); }
function closeDrawer() { emojiDrawer.classList.remove('open'); }
openEmojiBtn.onclick = openDrawer;
addMoreEmojiBtn.onclick = openDrawer;
emojis.forEach(emoji => {
    const btn = document.createElement('button');
    btn.className = 'text-4xl hover:scale-110 transition-transform p-2';
    btn.textContent = emoji;
    btn.onclick = () => { addSticker(emoji); closeDrawer(); };
    emojiList.appendChild(btn);
});

switchCameraBtn.onclick = () => {
    currentFacingMode = currentFacingMode === 'user' ? 'environment' : 'user';
    initCamera();
};

initCamera();
