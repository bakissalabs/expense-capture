# The demo video

What the video attached to the release shows, and how to record it again. It lasts 2 min 14 s
and follows one session, from the app's icon to the CSV export: connecting to the server, a
sample invoice accepted with nothing to type, a second one refused then corrected, the Factur-X,
the export. A photo taken with the camera closes it.

## Script

English interface, light mode, an Android emulator (1080 × 2400). No voice: a caption under the
phone names the step and says what happens, a blue dot shows every tap and scroll, and what
matters is enlarged while the rest of the screen darkens. The waits for the server are cut,
typing is slightly sped up, and some images are held long enough to read.

| Time | Step | On screen | Captions |
|---|---|---|---|
| 0:00 | Title | The app icon, the name, one line: *Invoices to Factur-X, offline first.* | — |
| 0:03 | 1 · Open | The phone's home screen, a tap on the icon, the empty list and its demo mode notice. | *The app opens in demo mode: it works with no server.* |
| 0:10 | 2 · Connect | Settings: demo mode off, the server's address, *Save and test*, *Connected: dataset 1.1.0*, then back to the list. | *In Settings, turn demo mode off…* / *…and connect the app to your server: the invoice-to-facturx API.* |
| 0:22 | 3 · Read | *Add a sample invoice* (INV-003): the fields fill in, *212 Cashed*, then *Accepted by the server* in the list. | *Add a sample invoice: its photo goes to the server.* / *The fields fill in from a local model's recorded answer. The server checks the sums.* / *Every check passed: the Factur-X goes to the e-invoicing platform.* / *Accepted, with nothing to type.* |
| 0:43 | 4 · Check | *Add a sample invoice* (INV-088), a handwritten amount: *The server asks for a check*. The total is typed as 57.17 and refused; it is corrected to 157.17, the number gets `-B`, and it is confirmed again. | *Second sample: someone corrected the amount by hand.* / *The server does not guess: it asks a person to check.* / *Type the handwritten amount, 57.17…* / *…and confirm.* / *The server refuses it.* / *Open it to see why: the sums give 157.17.* / *Type the right total.* / *A corrected invoice needs a new number: add “-B”.* / *Confirm again: this time it goes through.* |
| 1:31 | 5 · Send | INV-088 at *212 Cashed*, *Share the Factur-X*, then *Print* in the share sheet, whose preview shows the PDF. | *The platform has it: status 212, cashed.* / *Open it, and share the Factur-X…* / *…a PDF that also carries the invoice data (EN 16931).* |
| 1:51 | 6 · Export | Back to the list, *Export CSV*: the share sheet with `invoices-….csv`. | *Back to the list, to export every invoice as a CSV file.* |
| 1:58 | 7 · Your own invoices | *Scan an invoice*: the camera, *Take photo*, the photo on the invoice's screen, being read by the server. | *For a paper invoice, scan it: take a photo.* / *The photo goes to the server. You check what it read.* |
| 2:07 | End | The repository's address, *Try it: Android APK, or iOS from the source.* and *The APK opens in demo mode: sample invoices, no server needed.* In small type: *Waits are cut. Sample invoices replay recorded answers of a local model. The e-invoicing platform is a mock.* | — |

## Recording plan

1. **The server.** In a clone of invoice-to-facturx at `v0.1.1`, `make up` (API on port 8000,
   recorded answers, mock platform). The two samples are answered from the recorded answers;
   the photo of step 7 needs a local model and `EXTRACT_LLM_MODE=live`, so restart the API in
   that mode before this last take. The video stops before its reading ends.
2. **The app.** A release build on a fresh emulator: `npx expo run:android --variant release`,
   or the release APK with `adb install`. English, light mode, font size default, a clean
   status bar: `adb shell settings put global sysui_demo_allowed 1`, then
   `adb shell am broadcast -a com.android.systemui.demo -e command enter` and
   `... -e command clock -e hhmm 0941`.
3. **The camera.** Put an invoice photo of the dataset (for example `INV-052`) on a plain
   background, about 1300 px wide, and start the emulator with
   `-camera-back imagefile:<that image>`. A larger image can time out when the photo is taken.
4. **Order of the takes.** Steps 1 to 6 in order, on a fresh install, without clearing the list:
   *Add a sample invoice* picks the sample from the number of invoices already in it (INV-003
   first, then INV-088). The photo comes last, once the camera preview shows an image.
5. **Recording.** `adb shell screenrecord --bit-rate 16000000 /sdcard/take.mp4` (three minutes
   at most per take), then `adb pull`. Drive the taps from a script that logs the time and place
   of each one: the edit draws the blue dot from that log. Scroll a field well above the keyboard
   before typing in it.
6. **Editing.** Convert the takes to a constant 30 frames per second, cut the waits, fade between
   the takes, add the dot, the enlarged elements and the captions. 1080 × 1920, H.264, no sound,
   under 20 MB. Export as `expense-capture-demo.mp4`.
7. **Publishing.** Attach it to the release: `gh release upload v0.1.0 expense-capture-demo.mp4`.
