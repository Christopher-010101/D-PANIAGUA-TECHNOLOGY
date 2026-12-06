(() => {
  const canvas = document.querySelector("#storeIntroCanvas");
  const video = document.querySelector("#storeIntroVideo");
  const createButton = document.querySelector("#generateIntroVideo");
  const listenButton = document.querySelector("#listenIntro");
  const status = document.querySelector("#multimediaStatus");
  if (!canvas || !video || !createButton || !listenButton || !status) return;

  const context = canvas.getContext("2d");
  const durationMs = 12000;
  const narration = "Bienvenido a D'Paniagua Technology, tecnología para avanzar. Encuentra celulares, laptops, tablets y electrodomésticos. Explora ofertas y combos, y consulta las reseñas de clientes. Agrega tus productos al carrito y revisa las formas de pago disponibles.";
  let videoUrl = "";
  let recording = false;

  function roundedRect(ctx, x, y, width, height, radius, fill, stroke) {
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, width, height, radius);
    } else {
      const r = Math.min(radius, width / 2, height / 2);
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + width, y, x + width, y + height, r);
      ctx.arcTo(x + width, y + height, x, y + height, r);
      ctx.arcTo(x, y + height, x, y, r);
      ctx.arcTo(x, y, x + width, y, r);
      ctx.closePath();
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function drawPhone(ctx, x, y, scale, pulse) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.shadowColor = "#ef233c88";
    ctx.shadowBlur = 24 + pulse * 10;
    roundedRect(ctx, 0, 0, 116, 210, 20, "#141720", "#686b78");
    ctx.shadowBlur = 0;
    roundedRect(ctx, 8, 12, 100, 184, 14, "#0d1018", "#2f3340");
    const glow = ctx.createLinearGradient(12, 18, 100, 190);
    glow.addColorStop(0, "#ef233c");
    glow.addColorStop(.52, "#742338");
    glow.addColorStop(1, "#14283a");
    roundedRect(ctx, 16, 26, 84, 150, 10, glow);
    ctx.fillStyle = "#fff";
    ctx.globalAlpha = .88;
    ctx.font = "700 11px Manrope, sans-serif";
    ctx.fillText("TECNOLOGÍA", 25, 92);
    ctx.fillText("PARA AVANZAR", 25, 108);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#e7e8ee";
    roundedRect(ctx, 43, 6, 30, 3, 2, "#7e8290");
    ctx.restore();
  }

  function drawLaptop(ctx, x, y, scale, pulse) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.shadowColor = "#749cff66";
    ctx.shadowBlur = 22 + pulse * 8;
    roundedRect(ctx, 0, 0, 210, 135, 12, "#171a23", "#737989");
    ctx.shadowBlur = 0;
    const screen = ctx.createLinearGradient(12, 12, 198, 122);
    screen.addColorStop(0, "#172d48");
    screen.addColorStop(.6, "#23243a");
    screen.addColorStop(1, "#9f2439");
    roundedRect(ctx, 10, 10, 190, 111, 6, screen);
    ctx.fillStyle = "#fff";
    ctx.font = "700 12px Manrope, sans-serif";
    ctx.fillText("D'PANIAGUA", 28, 62);
    ctx.fillStyle = "#ff5267";
    roundedRect(ctx, 28, 75, 80, 4, 3, "#ff5267");
    ctx.beginPath();
    ctx.moveTo(-12, 137);
    ctx.lineTo(222, 137);
    ctx.lineTo(205, 150);
    ctx.lineTo(5, 150);
    ctx.closePath();
    ctx.fillStyle = "#aeb2bf";
    ctx.fill();
    ctx.restore();
  }

  function drawScreen(ctx, x, y, scale, pulse) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.shadowColor = "#ef233c66";
    ctx.shadowBlur = 24 + pulse * 8;
    roundedRect(ctx, 0, 0, 212, 130, 12, "#171a23", "#737989");
    ctx.shadowBlur = 0;
    const screen = ctx.createLinearGradient(12, 12, 200, 118);
    screen.addColorStop(0, "#1e2739");
    screen.addColorStop(.52, "#141722");
    screen.addColorStop(1, "#92253b");
    roundedRect(ctx, 10, 10, 192, 105, 7, screen);
    ctx.fillStyle = "#f3f4f8";
    ctx.font = "700 12px Manrope, sans-serif";
    ctx.fillText("OFERTAS Y COMBOS", 25, 66);
    ctx.fillStyle = "#ef233c";
    ctx.beginPath();
    ctx.arc(105, 134, 5, 0, Math.PI * 2);
    ctx.fill();
    roundedRect(ctx, 91, 139, 28, 18, 4, "#555a68");
    roundedRect(ctx, 70, 156, 70, 6, 4, "#777c8a");
    ctx.restore();
  }

  function drawFrame(elapsed) {
    const ctx = context;
    const width = canvas.width;
    const height = canvas.height;
    const time = Math.max(0, elapsed);
    const scene = Math.min(4, Math.floor(time / 2400));
    const sceneTime = (time % 2400) / 2400;
    const lift = Math.sin(sceneTime * Math.PI) * 11;
    const pulse = (Math.sin(time / 500) + 1) / 2;

    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, "#11131b");
    background.addColorStop(.56, "#090b11");
    background.addColorStop(1, "#171018");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(770, 190, 10, 770, 190, 310);
    glow.addColorStop(0, `rgba(239,35,60,${.12 + pulse * .1})`);
    glow.addColorStop(1, "rgba(239,35,60,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(410, 0, 550, 460);

    ctx.strokeStyle = "rgba(255,255,255,.035)";
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    ctx.fillStyle = "#ff5267";
    ctx.font = "800 16px Manrope, sans-serif";
    ctx.letterSpacing = "2px";
    ctx.fillText("D'PANIAGUA TECHNOLOGY", 62, 70);
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "#f9f9fb";
    ctx.font = "800 47px Manrope, sans-serif";

    const headlines = [
      ["Tecnología para", "avanzar."],
      ["Lo que buscas,", "en un solo lugar."],
      ["Ofertas y combos", "para tu hogar."],
      ["Compra de forma", "clara y sencilla."],
      ["D'Paniagua", "Technology"]
    ];
    const descriptions = [
      "Una tienda pensada para descubrir tecnología.",
      "Celulares, laptops, tablets y más categorías.",
      "Encuentra opciones para tu hogar y tus equipos.",
      "Revisa productos, reseñas y formas de pago.",
      "Tecnología para avanzar contigo."
    ];
    const opacity = Math.min(1, sceneTime * 4 + .15);
    ctx.globalAlpha = opacity;
    ctx.fillText(headlines[scene][0], 62, 238 + lift);
    ctx.fillText(headlines[scene][1], 62, 295 + lift);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#b8bac5";
    ctx.font = "500 18px 'DM Sans', sans-serif";
    ctx.fillText(descriptions[scene], 64, 342 + lift);

    const iconLift = lift * .45;
    drawPhone(ctx, 650, 160 - iconLift, .91, pulse);
    drawLaptop(ctx, 754, 295 + iconLift, .82, pulse);
    drawScreen(ctx, 704, 90 + iconLift, .82, pulse);

    ctx.fillStyle = "#a5a7b0";
    ctx.font = "600 13px 'DM Sans', sans-serif";
    ctx.fillText("CELULARES   ·   COMPUTADORAS   ·   HOGAR", 62, 480);
    ctx.fillStyle = "rgba(255,255,255,.16)";
    roundedRect(ctx, 62, 504, 836, 5, 3, "rgba(255,255,255,.16)");
    roundedRect(ctx, 62, 504, 836 * Math.min(1, time / durationMs), 5, 3, "#ef233c");
  }

  drawFrame(0);

  createButton.addEventListener("click", () => {
    if (recording) return;
    if (!canvas.captureStream || typeof MediaRecorder === "undefined") {
      status.textContent = "Este navegador no permite preparar el video. La presentación ilustrada sigue visible y puedes escuchar el audio.";
      return;
    }

    const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
      .find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      status.textContent = "Este navegador no ofrece un formato de video compatible. La presentación ilustrada sigue visible.";
      return;
    }

    recording = true;
    createButton.disabled = true;
    createButton.textContent = "Preparando video…";
    listenButton.disabled = true;
    video.classList.add("hidden");
    canvas.classList.remove("hidden");
    status.textContent = "Preparando la presentación original. Tardará unos segundos.";

    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1800000 });
    const chunks = [];
    const startedAt = performance.now();

    recorder.addEventListener("dataavailable", (event) => {
      if (event.data && event.data.size) chunks.push(event.data);
    });
    recorder.addEventListener("error", () => {
      stream.getTracks().forEach((track) => track.stop());
      recording = false;
      createButton.disabled = false;
      createButton.textContent = "Crear y reproducir video";
      listenButton.disabled = false;
      status.textContent = "No se pudo preparar el video en este navegador. La presentación ilustrada sigue disponible.";
    }, { once: true });
    recorder.addEventListener("stop", () => {
      stream.getTracks().forEach((track) => track.stop());
      recording = false;
      createButton.disabled = false;
      createButton.textContent = "Volver a crear video";
      listenButton.disabled = false;
      if (!chunks.length) {
        status.textContent = "No se pudo preparar el video. Inténtalo de nuevo.";
        return;
      }
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      videoUrl = URL.createObjectURL(new Blob(chunks, { type: mimeType }));
      video.src = videoUrl;
      video.classList.remove("hidden");
      canvas.classList.add("hidden");
      video.play().catch(() => {
        status.textContent = "El video ya está listo. Pulsa reproducir para verlo.";
      });
      status.textContent = "Video listo. Incluye subtítulos en español y controles para pausarlo o repetirlo.";
    }, { once: true });

    recorder.start(300);
    const animate = (now) => {
      const elapsed = now - startedAt;
      drawFrame(elapsed);
      if (elapsed >= durationMs) {
        if (recorder.state === "recording") recorder.stop();
        return;
      }
      requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  });

  listenButton.addEventListener("click", () => {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      status.textContent = "Este navegador no incluye lectura en voz alta. El video sigue disponible.";
      return;
    }
    const synthesis = window.speechSynthesis;
    if (synthesis.speaking) {
      synthesis.cancel();
      listenButton.textContent = "Escuchar presentación";
      listenButton.setAttribute("aria-pressed", "false");
      status.textContent = "Audio detenido.";
      return;
    }

    const utterance = new SpeechSynthesisUtterance(narration);
    utterance.lang = "es-DO";
    utterance.rate = .94;
    utterance.pitch = 1;
    utterance.onend = () => {
      listenButton.textContent = "Escuchar presentación";
      listenButton.setAttribute("aria-pressed", "false");
      status.textContent = "Terminó la presentación de audio.";
    };
    utterance.onerror = () => {
      listenButton.textContent = "Escuchar presentación";
      listenButton.setAttribute("aria-pressed", "false");
      status.textContent = "No se pudo iniciar el audio. Revisa la voz disponible en tu dispositivo.";
    };
    listenButton.textContent = "Detener audio";
    listenButton.setAttribute("aria-pressed", "true");
    status.textContent = "Reproduciendo la presentación de audio.";
    synthesis.speak(utterance);
  });

  window.addEventListener("pagehide", () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, { once: true });
})();
