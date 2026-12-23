import { useEffect, useRef, useState } from "react";
import startup from "../../../assets/audio/xp-startup.wav";
import shutdown from "../../../assets/audio/windows-shutdown.mp3";

export default function MediaPlayer() {
  const [tracks, setTracks] = useState([
    { title: "Windows XP Startup", url: startup },
    { title: "Windows XP Shutdown", url: shutdown },
  ]);
  const [index, setIndex] = useState(0);
  const player = useRef(null);
  const canvas = useRef(null);
  const graph = useRef(null);
  const urls = useRef([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    const local = urls.current;
    return () => {
      local.forEach(url => URL.revokeObjectURL(url));
      graph.current?.context.close();
      cancelAnimationFrame(graph.current?.frame);
    };
  }, []);

  function visualize() {
    if (!window.AudioContext) return;
    if (!graph.current) {
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 128;
      context.createMediaElementSource(player.current).connect(analyser).connect(context.destination);
      graph.current = { analyser, context };
    }
    const audio = graph.current;
    audio.context.resume();
    const levels = new Uint8Array(audio.analyser.frequencyBinCount);
    const ctx = canvas.current.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, "#ffe26a");
    gradient.addColorStop(0.55, "#52edca");
    gradient.addColorStop(1, "#076cd8");
    ctx.fillStyle = gradient;
    const draw = () => {
      ctx.clearRect(0, 0, 512, 128);
      audio.analyser.getByteFrequencyData(levels);
      levels.forEach((value, i) => ctx.fillRect(i * 8, 128, 6, -value / 2));
      if (!player.current?.paused) audio.frame = requestAnimationFrame(draw);
    };
    cancelAnimationFrame(audio.frame);
    draw();
  }

  return <div className="xp-player">
    <strong>Now Playing · {tracks[index].title}</strong>
    <canvas ref={canvas} width="512" height="128" aria-hidden="true" />
    <audio ref={player} src={tracks[index].url} controls onPlay={visualize}
      onError={() => setError(true)} onLoadedData={() => setError(false)} />
    {error && <span>Cannot play this file. Choose another audio file.</span>}
    <select aria-label="Playlist" size={4} value={index} onChange={e => setIndex(Number(e.target.value))}>
      {tracks.map(({ title }, i) => <option key={i} value={i}>{i + 1}. {title}</option>)}
    </select>
    <label>Open local music <input type="file" accept="audio/*" multiple onChange={event => {
      const added = Array.from(event.target.files, file => {
        const url = URL.createObjectURL(file);
        urls.current.push(url);
        return { title: file.name, url };
      });
      if (!added.length) return;
      setTracks([...tracks, ...added]);
      setIndex(tracks.length);
    }} /></label>
  </div>;
}
