import { email, github, linkedin, resume } from '@/content';
import { qr } from './qr';

// the end of the journey: a boarding pass with every way to reach me
export function Pass() {
  return (
    <div className="pass">
      <div className="trip-part">
        <p className="cities">
          <span>
            BLR<small>Bengaluru</small>
          </span>
          <svg viewBox="0 0 200 40" aria-label="to" role="img">
            <path d="M8 20h184" />
            <circle cx="8" cy="20" r="6" />
            <path className="jet" d="M86 20l-9-15h7l15 12h17q8 0 9 3-1 3-9 3h-17l-15 12h-7z" />
            <circle cx="192" cy="20" r="6" />
          </svg>
          <span>
            DUB<small>Dublin</small>
          </span>
        </p>
        <dl>
          <div>
            <dt>Passenger</dt>
            <dd>Sai Deep K</dd>
          </div>
          <div>
            <dt>Moved</dt>
            <dd>September 2025</dd>
          </div>
          <div>
            <dt>Now at</dt>
            <dd>Adaptemy</dd>
          </div>
          <div>
            <dt>Job</dt>
            <dd>Technical QA Engineer</dd>
          </div>
        </dl>
      </div>
      <div className="stub">
        <ul>
          {email && (
            <li>
              <a href={`mailto:${email}`}>Email</a>
            </li>
          )}
          <li>
            <a href={linkedin}>LinkedIn</a>
          </li>
          <li>
            <a href={github}>GitHub</a>
          </li>
          {resume && (
            <li>
              <a href={resume} download>
                Resume, PDF
              </a>
            </li>
          )}
        </ul>
        <figure>
          <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label="Code that opens my LinkedIn on a phone" shapeRendering="crispEdges">
            <path d={qr.path} />
          </svg>
          <figcaption>Scan for LinkedIn</figcaption>
        </figure>
      </div>
    </div>
  );
}
