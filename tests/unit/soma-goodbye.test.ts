import { describe, expect, it } from "vitest";
import { saysGoodbye } from "../../src/utils/soma-goodbye";

describe("goodbye", () => {
  it.each(["Bye.", "Goodbye, Soma.", "Good bye", "Bye bye", "Okay, bye!", "Thank you, goodbye.", "Good-bye Sona", "See you later", "Close", "Okay stop", "That's all", "बाय सोमा", "अलविदा", "No thank you.", "No, thanks", "Okay, you can go", "You may go now", "That was very helpful, thank you so much, bye", "I think I have everything I need, no thank you", "नहीं धन्यवाद"])("leaves on %s", (said) => expect(saysGoodbye(said)).toBe(true));
  it.each(["Take me to settings", "Stop the booking for Monday", "How close is my report to being ready?", "Reports by date", "Yes", "Can I buy a test?", "Thank you", "No", "Can you go to my reports?"])("stays on %s", (said) => expect(saysGoodbye(said)).toBe(false));
});
