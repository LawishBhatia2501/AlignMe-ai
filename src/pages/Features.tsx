import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  ScanLine,
  ShieldCheck,
  ChartNoAxesCombined,
  BellRing,
  Camera,
  Cpu,
} from "lucide-react";
import photo from "../assets/hero-posture.jpg";
const steps = [
  [
    ScanLine,
    "Set your baseline",
    "Face your webcam and sit comfortably for a four-second calibration.",
  ],
  [
    BellRing,
    "Get gentle reminders",
    "Choose how long to wait before a posture alert or a movement break.",
  ],
  [
    ChartNoAxesCombined,
    "See your progress",
    "Review your posture score and compare daily, weekly and monthly trends.",
  ],
] as const;
export default function Features() {
  return (
    <>
      <section className="hero">
        <div>
          <p className="kicker">
            <span className="pulse" />
            AI posture monitor
          </p>
          <h1>
            Find your
            <br />
            <em>balance</em>
            <br className="narrowBreak" /> at your desk.
          </h1>
          <p className="intro">
            Get real-time feedback on how you sit, with gentle reminders to
            adjust your posture and take breaks.
          </p>
          <div className="buttons">
            <Link className="cta" to="/monitor">
              <Camera />
              Start monitoring
            </Link>
            <Link className="secondary" to="/dashboard">
              View progress
              <ArrowRight />
            </Link>
          </div>
          <p className="privacy">
            <ShieldCheck size={17} />
            Your camera feed stays in your browser.
          </p>
        </div>
        <div className="heroImage">
          <svg
            viewBox="0 0 1920 1080"
            preserveAspectRatio="xMidYMid slice"
            role="img"
            aria-label="Posture illustration showing ear, shoulder and hip alignment at a desk"
          >
            <image href={photo} width="1920" height="1080" />
            <path
              d="M725 406L711 511L747 747L965 753L1002 952M711 511L761 652L923 646"
              stroke="#dcffa8"
              strokeWidth="4"
              fill="none"
            />
            {[
              [725, 406],
              [711, 511],
              [747, 747],
              [965, 753],
              [1002, 952],
              [761, 652],
              [923, 646],
            ].map(([x, y]) => (
              <g key={y}>
                <circle cx={x} cy={y} r={23} fill="#bdff9740" />
                <circle
                  cx={x}
                  cy={y}
                  r={10}
                  fill="#d7ff98"
                  stroke="#fff"
                  strokeWidth="3"
                />
              </g>
            ))}
          </svg>
          <span className="illustration">
            <ScanLine size={15} />
            Posture preview
          </span>
        </div>
      </section>
      <section className="steps">
        {steps.map(([Icon, title, description], i) => (
          <article key={title}>
            <div>
              <span>
                <Icon />
              </span>
              <small>0{i + 1}</small>
            </div>
            <h2>{title}</h2>
            <p>{description}</p>
          </article>
        ))}
      </section>
      <Link to="/hardware" className="simLink">
        <Cpu />
        Explore the MPU6050 simulation
        <ArrowUpRight />
      </Link>
    </>
  );
}
