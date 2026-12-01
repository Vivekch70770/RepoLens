package legacy;

import java.util.List;

public class Greeter {
    public String greet(String name) {
        if (name == null || name.isEmpty()) { return "hi"; }
        return "hello " + name;
    }
}
