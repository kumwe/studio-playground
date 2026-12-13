# Try the page builder

[Open Kumwe Studio](https://studio.kumwe.net/) · [Integration guide](https://studio.kumwe.net/guides/integrate/) · [Agent guide](https://studio.kumwe.net/agents.md)

Give the sample walking tour a new title, check it on a phone-sized canvas, then reopen your work.
Your draft lives in this tab. Choose **Download project JSON** before you reload, leave the playground or start over.

## Change the tour title

1. In the walking tour, open **Content** and find **Tour title**.
2. Enter **A morning walk through central Windhoek**. Press Tab or click outside the field to apply the change.
3. Return to **Blueprint** and select **Canvas** if the panels are collapsed. The heading now shows your title. Under **Preview width**, try **Mobile**, **Tablet** and **Desktop** to see where the heading wraps.

The **Model** defines the title field. The **Blueprint** connects a heading to that field. **Content** holds the words for this tour. You can change those words without rearranging the page or saving a revision.

## Keep a copy

Choose **Download project JSON** to keep the layout, field definitions and values together in `kumwe-studio-project.json`. To resume, choose **Import project JSON** and select that file. Check that your new title reappears. Import replaces the current draft.

**Download save-intent JSON** shows what Studio would ask an application to save. For example, **Save as new type** describes a reusable layout and fields without this tour’s values. This file cannot reopen the project. Neither download publishes a page.

## Preview the tour with PHP

1. Stay in the editor if you see **Start PHP preview**. If your release is ahead of Producer, download your project and open **PHP demo**. This separate editor offers the matching release and accepts compatible project files via **Import project JSON**.
2. Choose **Start PHP preview**. The first run loads PHP and Kumwe Producer in your browser. Check that the preview shows your new heading.
3. Change **Tour title** again and press Tab. Producer updates the preview automatically. Choose **Stop PHP preview** when you are finished. Download the project again to keep the latest edit.

## Build a second page

1. After downloading your tour, choose **Start blank**.
2. In **Blueprint**, open **Blocks**. Type **Hero** in **Search blocks and patterns** and choose **Hero** under **Patterns**. Look for the heading **Build something meaningful**.
3. Choose **Undo** to remove the whole pattern, then **Redo** to bring it back. Clear the search to explore the other patterns and individual blocks.
4. In **Outline**, use the arrow keys to focus **Heading**. Press **Alt+Down Arrow** to move it below the paragraph, then **Alt+Up Arrow** to move it back.

## If something looks wrong

- **The title still shows the old text.** Leave the field, then check **Blueprint**. In Studio 0.1.0-beta.14, the tour title updates when you leave the field.
- **A warning repeats after import.** In beta.14, reopening a block with an empty required binding can repeat the same warning. Check the block and supply its missing value. Repeated warnings alone do not mean the block was duplicated.
- **An image or collection is unavailable.** Some blocks need media or records from a host application. The playground has no access to your private media library or database.
