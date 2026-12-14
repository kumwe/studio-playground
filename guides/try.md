# Try the page builder

[Open Kumwe Studio](https://studio.kumwe.net/) and start with a finished page. Switch examples using the pictures above the editor. On a phone, swipe through them to reach **Start blank**. Each demo keeps its own draft in this tab. Before reloading or leaving the playground, open **Project files** and choose **Download project JSON**.

## Choose a page

| Demo                                                            | Try this                                                                 |
| --------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Kumwe homepage](https://studio.kumwe.net/?demo=home)           | Rewrite the headline, swap the image and text, then move a product card. |
| [Studio product page](https://studio.kumwe.net/?demo=studio)    | Rearrange the illustrated sections and change the release status.        |
| [Workshop registration](https://studio.kumwe.net/?demo=contact) | Change the fields and test a visitor form with sample data.              |
| [Windhoek walking tour](https://studio.kumwe.net/?demo=tour)    | Change **Tour title** to see how a single field supplies a heading.      |
| [Blank page](https://studio.kumwe.net/?demo=blank)              | Insert a ready-made pattern or build a layout block by block.            |

## Edit the homepage

1. Choose **Edit headline**. Studio opens **Content** and selects **Page title**. Type **Build with Kumwe** and press Tab. You can also change the paragraph under **Introduction**.
2. Choose **Back to page** to return to **Blueprint**. Look for your new heading near the meerkat. On a phone the image appears below the text.
3. Try **Mobile**, **Tablet** and **Desktop**. Watch how the image and product cards change position as the page narrows.

**Model** defines which fields are available. **Content** supplies their values for this page. **Blueprint** arranges blocks and connects them to those fields. You can also edit a block's own text directly. In **Outline**, focus the first **Badge**, press **Right Arrow** and change its label. Choose **Back** to return to the outline.

## Move an image or a card

1. In **Blueprint**, open **Outline** and select the first **Image** under the first **Columns** block.
2. Choose **Move up** or press **Alt+Up Arrow** with **Image** focused. On desktop the image moves to the left of the text. On mobile it moves above the text.
3. Choose **Undo**, then **Redo**. Try the same move on the second **Card** in the product grid. Use **Alt+Down Arrow** to move a block back.

To replace the illustration, select it on the page or focus **Image** in **Outline** and press **Right Arrow**. Enter **workshop** in **Search media**, choose **Search media library** and pick a thumbnail. Check **Media alternative text**. The image and its description move together. The playground uses a local collection of Kumwe illustrations.

## Add a block or pattern

1. [Start blank](https://studio.kumwe.net/?demo=blank) and choose **Hero** under **Start with a layout**. A heading, paragraph and button appear together. **Undo** removes the whole pattern. You can also start with **Feature grid** or **2 columns**.
2. Open **Blocks** if the library is hidden. Enter **Heading** in **Search blocks and patterns**. Drag its tile onto the page and release it when the placement indicator appears. You can also click the tile or focus it and press Enter.
3. Select the heading on the page to edit it. To insert another block immediately below it, use **Add after** and choose a block. Try **Undo** to reverse the insertion.

## Test a registration form

1. Open the workshop demo and choose **Try form**. Select **Check my registration** with empty fields to see a required-field message.
2. Choose **Use sample details**, set **Places** to 7 and check again. Change it to 2 and repeat. A successful check clears the form. No booking is made or sent.
3. Choose **Back to editor**. Change **Workshop title** in **Content** and press Tab. Add a text field in **Model**, then reopen **Try form** to see both changes.

The playground builds this form from the Studio Model. **Use sample details** reads the fictional values in Content. Use sample data only.

## Preview and reopen your draft

If **Start PHP preview** appears, choose it to render your draft with Kumwe Producer. Otherwise, download your draft first and open the [PHP demo](https://studio.kumwe.net/php/). It starts a separate session with matching versions of Studio and Producer. Choose **Start PHP preview**, change a title in **Content** and press Tab. The preview updates locally. **Stop PHP preview** leaves the draft editable.

Open **Project files** and choose **Download project JSON**. To resume, choose **Import project JSON** and select your file. Import replaces the current draft. **Download save-intent JSON** describes a save request for an application. Only the project file reopens the workspace.

To start over, choose **Reset demo** on the active page or **Restore tour** for the walking tour.

## Send feedback

Choose **Give feedback on GitHub** below the editor. The link opens an issue draft with the example URL and Studio version. Describe the steps, what you expected, what happened and the browser you used. Leave out private projects and personal details. You can review the report before you submit it.

## Run the starter locally

To try Studio on your own machine, choose **Download starter** below the editor, extract it and follow `README.txt`. The Windhoek walking tour opens automatically. You can restore it by importing the included `tour.json`.

For host setup, read the [integration guide](https://studio.kumwe.net/guides/integrate/) or the [agent guide](https://studio.kumwe.net/agents.md).
