# Target: the 30-second clip reads instantly

Goal: someone who has never seen CodeTown watches a short clip and gets it at once: "that's my
repo as a city, and that little figure is Claude working on it right now."

Judged from `00-before/` (three repos, snapshot and `watch --browser`) and a scripted live run of
the unchanged code. Each item is something you can see in a frame.

1. **A good first frame.** Today the camera centres on the Town Hall lectern at the front edge,
   so the town sits in the top-right corner, its towers run off the top, and half the frame is
   empty water. Target: the built-up town centred and whole on load, for all three repos.
2. **A status bar that explains instead of covering.** Today a 140 px dark band hides the tallest
   towers and collides with labels, and says `town: 1 agents: claude. main at 01a4cab`. Target:
   a compact strip that doesn't cover the town, and says in plain words what Claude is doing.
3. **You can read whose repo it is.** Today nothing in the town is named, so it could be any
   city. Target: folder names over their districts at town zoom, and file names on the biggest
   buildings as you get closer, without labels piling on each other.
4. **Claude is easy to spot.** Today the figure is under a tile wide, the same hue as the amber
   floors, and its own label sits on top of it. Target: you find the figure in under a second at
   any zoom: a marker above it, the label clear of the body, a size that survives a wide shot.
5. **An edit is an event.** Scaffolding already reads well up close, in a muddy team colour.
   Target: the moment a file changes, its building visibly reacts (a flash and a bright
   scaffold), and its file name is on screen, so the cause and effect is obvious.
6. **The camera follows the action and keeps the city in shot.** Today follow mode zooms to 18
   tiles, so you see the figure but lose the town; a newcomer sees a street, not a repo.
   Target: wide enough to see the figure and the neighbourhood it is walking through, eased, and
   never framing the figure under the status bar.
7. **Claude goes home.** The README says Claude returns to Town Hall when done; today a plain
   session stays at the last building forever, and Town Hall is a brown box smaller than a tree.
   Target: Town Hall is a landmark you can name at a glance, and the figure walks back to it
   when the work goes quiet.
8. **It records cleanly.** No clipped or overlapping geometry, no label over the figure, smooth
   motion at 30 fps or better, and the picture survives GIF compression (the 1 px dither is
   noise there).
