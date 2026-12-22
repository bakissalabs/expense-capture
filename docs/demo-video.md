# The 90-second video

What the video attached to the release shows, and how to record it again. It shows the whole
chain: a photo, the server's reading, a review, the Factur-X, the sending to the platform and
the CSV export. The demo mode is mentioned once and not shown: it is what the APK opens on.

## Script

English interface, light mode, an Android emulator (Pixel, 1080 × 2400). One caption per shot,
at the bottom, no voice. The waits for the server are cut; nothing else is.

| Time | Shot | On screen | Caption |
|---|---|---|---|
| 0–6 s | Title | The app icon, the name, one line: *Receipts to Factur-X, offline first.* | — |
| 6–12 s | Settings | Demo mode off, the server's address, *Save and test*, *Connected: dataset 1.1.0*. | *The app talks to one server: the invoice-to-facturx API, running locally.* |
| 12–22 s | Photo | *Scan a receipt*: the camera, *Take photo*, the photo in the receipt. | *A photo of an invoice. It stays on the phone until it is sent.* |
| 22–34 s | Reading | *Add a sample receipt* (INV-003): *Being read by the server*, then the fields fill in: *Fields read on the server, where every check passed*. | *A sample invoice: a local model's recorded answer, its sums checked by the server.* |
| 34–40 s | Platform | INV-003: *Factur-X sent to the platform: 212 Cashed.*, then *Accepted by the server* in the list. | *Every check passed: Factur-X, then the e-invoicing platform.* |
| 40–62 s | Review | *Add a sample receipt* (INV-088): *Fields read by …*, with the model's name, and *The server asks for a check* (a handwritten amount). The total is typed as 57.17, *Confirm*: *The server refused: The total including VAT should be 157.17, not 57.17.* Corrected to 157.17, number `-B`, *Confirm*. | *A sample with a handwritten correction: a person checks. A wrong amount is refused, with the reason.* |
| 62–74 s | Factur-X | INV-088 reaches *212 Cashed*; *Share the Factur-X*, then *Print* in the share sheet, whose preview shows the PDF. | *The corrected invoice goes out as Factur-X (EN 16931).* |
| 74–82 s | CSV | Back to the list, *Export CSV*: the share sheet with `expenses-….csv`. | *Every receipt, with its status, as a CSV file.* |
| 82–90 s | End | The repository's address and *Try it: Android APK, or iOS from the source.* In small type: *Waits are cut. Sample invoices replay recorded answers of the local model.* | *The APK opens in demo mode: sample invoices, no server needed.* |

## Recording plan

1. **The server.** In a clone of invoice-to-facturx at `v0.1.1`, `make up` (API on port 8000,
   recorded answers, mock platform). The two samples are answered from the recorded answers;
   the photo of the third shot is read by the local model if one runs (`EXTRACT_LLM_MODE=live`)
   and otherwise only shows the capture, so cut before its reading.
2. **The app.** A release build on a fresh emulator: `npx expo run:android --variant release`,
   or the release APK with `adb install`. English, light mode, font size default, a clean
   status bar: `adb shell settings put global sysui_demo_allowed 1`, then
   `adb shell am broadcast -a com.android.systemui.demo -e command enter` and
   `... -e command clock -e hhmm 0941`.
3. **The camera.** Put an invoice photo of the dataset (for example `INV-052`) on a plain
   background, about 1300 px wide, and start the emulator with
   `-camera-back imagefile:<that image>`. A larger image can time out when the photo is taken.
4. **Order of the takes.** *Add a sample receipt* picks the sample from the number of
   receipts already in the list (INV-003 first, then INV-088). Record the samples on a fresh
   install first, then the photo in its own take, and cut the photo in at 12 s.
5. **Recording.** `adb shell screenrecord --bit-rate 8000000 /sdcard/take.mp4` (three minutes
   at most per take), one take per row group, then `adb pull`. On iOS instead:
   `xcrun simctl io booted recordVideo take.mov`.
6. **Editing.** Cut the waits, add the captions (white on a dark band, 48 px), 1080 × 1920,
   H.264, no sound, under 20 MB. Export as `expense-capture-demo.mp4`.
7. **Publishing.** Attach it to the release: `gh release upload v0.1.0 expense-capture-demo.mp4`.
