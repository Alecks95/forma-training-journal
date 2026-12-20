// The last five seconds of rest.mp4 show “Rest complete”.
const endCard = 5;
const mode = 'picture-in-picture';

export function isFloating(video) {
  return (
    document.pictureInPictureElement === video ||
    video.webkitPresentationMode === mode
  );
}

export function supportsFloat(video) {
  if (typeof video.webkitSupportsPresentationMode === 'function')
    return video.webkitSupportsPresentationMode(mode);
  return (
    document.pictureInPictureEnabled &&
    typeof video.requestPictureInPicture === 'function'
  );
}

export function alignTimer(video, deadline) {
  if (!deadline || video.readyState < 1 || video.seeking) return;
  const position = video.duration - endCard - (deadline - Date.now()) / 1000;
  if (
    position >= 0 &&
    position < video.duration &&
    Math.abs(video.currentTime - position) > 0.6
  )
    video.currentTime = position;
}

export function enterFloat(video) {
  // Keep the presentation request in the tap handler. A play() interruption
  // during the transition is independent of whether the window opened.
  if (video.paused) video.play().catch(() => {});
  if (
    typeof video.webkitSetPresentationMode === 'function' &&
    supportsFloat(video)
  )
    return video.webkitSetPresentationMode(mode);
  return video.requestPictureInPicture();
}

export function stopFloat(video) {
  video.pause();
  if (document.pictureInPictureElement === video)
    document.exitPictureInPicture().catch(() => {});
  else if (video.webkitPresentationMode === mode)
    video.webkitSetPresentationMode('inline');
}
