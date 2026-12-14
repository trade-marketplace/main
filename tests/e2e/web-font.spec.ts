import { expect, test } from "@playwright/test";

test("the smaller web font renders UI and display text like the brand original", async ({ page }) => {
  await page.goto("/");
  const mismatches = await page.evaluate(async () => {
    const samples = [
      { wght: 400, wdth: 100, opsz: 14 },
      { wght: 650, wdth: 100, opsz: 14 },
      { wght: 750, wdth: 125, opsz: 14 },
      { wght: 900, wdth: 151, opsz: 28 },
    ];
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 64;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    const text = "Sorted in a flash.  $151.20  ·  TM-1025  ·  Tāhuna";
    const mismatches = [];
    for (const { wght, wdth, opsz } of samples) {
      const settings = { variationSettings: `"wdth" ${wdth}, "wght" ${wght}, "opsz" ${opsz}` };
      const frames = await Promise.all(["RobotoFlex", "RobotoFlex-Web"].map(async name => {
        const face = new FontFace(name + wght, "url(/fonts/roboto-flex/" + name + ".woff2)", settings);
        document.fonts.add(await face.load());
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.font = `32px "${face.family}"`;
        context.fillText(text, 0, 44);
        return context.getImageData(0, 0, canvas.width, canvas.height).data;
      }));
      if (!frames[0].some(value => value !== 0) || frames[0].some((value, i) => value !== frames[1][i])) {
        mismatches.push(settings.variationSettings);
      }
    }
    return mismatches;
  });
  expect(mismatches).toEqual([]);
});
