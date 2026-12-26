import { APP_VERSION, CONTACT } from '../../js/config/citation.js';

// The email client handles composition and attachment. The URI never contains session data.
export function reportMailto(subject, prompt) {
  const title = 'Bark Microquadrat Analyzer ' + APP_VERSION + ' — ' + subject;
  return 'mailto:' + CONTACT + '?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(prompt);
}
